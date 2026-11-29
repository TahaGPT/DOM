/**
 * Live-location page (F3.5) — the page an SOS / Help Circle SMS links to: <LIVE_BASE_URL>/?t=<token>.
 * Review fix 2026-11-29: index.html loaded MapLibre and supabase-js but had NO script, so it never showed anything.
 *
 * GET live-track (no custom headers → no CORS preflight) every 10 s (30 s once the signal is lost); shows the rider's
 * last position on a map, "updated N s ago / signal lost", battery, Call rider / Call 1122 / Google Maps, and three
 * reply buttons that POST to live-track. Ended links (I'm safe / 2 h expiry) show why they ended.
 */
import { COPY, REPLIES, liveTrackEndpoint, mapsLink, parseToken, pollDelayMs, readConfig, type ReplyKind } from './liveLogic.ts';
import { formatExpiredBanner, formatUpdatedAgo } from './staleness.ts';

type Lang = 'en' | 'ur';
type Live = {
  displayName: string;
  phone: string;
  lat: number | null;
  lng: number | null;
  battery: number | null;
  lastSeenAt: string | null;
  replyStatus: ReplyKind | null;
};
type MapLib = {
  Map: new (o: Record<string, unknown>) => { setCenter: (c: [number, number]) => void; resize: () => void };
  Marker: new (o?: Record<string, unknown>) => { setLngLat: (c: [number, number]) => { addTo: (m: unknown) => unknown } };
};

const w = window as unknown as { DOM_CONFIG?: Record<string, string>; maplibregl?: MapLib; __mapReady?: () => void };
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const cfg = readConfig(w);
const token = parseToken(location.search, location.pathname);
let lang: Lang = new URLSearchParams(location.search).get('lang') === 'ur' ? 'ur' : 'en';
let live: Live | null = null;
let ended: { reason: 'resolved' | 'timeout'; resolvedAt: string | null; displayName: string } | null = null;
let failed: 'not_found' | 'not_configured' | null = null;
let offline = false;
let map: InstanceType<MapLib['Map']> | null = null;
let marker: ReturnType<InstanceType<MapLib['Marker']>['setLngLat']> | null = null;
let markerObj: InstanceType<MapLib['Marker']> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let replyNote = '';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text; // textContent only: never inject server text as HTML
  return e;
}

function ensureMap(lat: number, lng: number) {
  const gl = w.maplibregl;
  if (!gl) return;
  if (!map) {
    map = new gl.Map({
      container: 'map',
      center: [lng, lat],
      zoom: 15,
      attributionControl: true,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '© OpenStreetMap contributors',
          },
        },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
      },
    });
    markerObj = new gl.Marker({ color: '#FC6B05' });
  }
  marker = markerObj!.setLngLat([lng, lat]);
  (marker as { addTo: (m: unknown) => unknown }).addTo(map);
  map.setCenter([lng, lat]);
}

function render() {
  const c = COPY[lang];
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
  $('title').textContent = c.title;
  $('test-flag').style.display = cfg && cfg.appEnv !== 'prod' ? 'block' : 'none';
  $('test-flag').textContent = c.test;
  const main = $('content');
  main.replaceChildren();

  if (failed) {
    main.append(el('div', { class: 'card' }, failed === 'not_found' ? c.notFound : c.notConfigured));
    $('map').style.display = 'none';
    return;
  }
  if (ended) {
    main.append(el('div', { class: 'card' }, formatExpiredBanner(ended.reason, ended.resolvedAt, ended.displayName, lang)));
    $('map').style.display = 'none';
    return;
  }
  if (!live) {
    main.append(el('div', { class: 'card' }, c.loading));
    return;
  }

  const name = live.displayName || 'DOM Rider';
  const status = el('div', { class: 'card', role: 'status', 'aria-live': 'polite' });
  status.append(el('h1', {}, c.sharing(name)));
  const lastMs = live.lastSeenAt ? Date.parse(live.lastSeenAt) : null;
  const ago = formatUpdatedAgo(lastMs, Date.now(), lang);
  status.append(el('p', { class: ago.signalLost ? 'warn' : 'muted' }, live.lat === null ? c.noPosition : ago.text));
  if (live.battery !== null) status.append(el('p', { class: 'muted' }, c.battery(live.battery)));
  if (offline) status.append(el('p', { class: 'warn' }, c.offline));
  main.append(status);

  const actions = el('div', { class: 'row' });
  if (live.phone) actions.append(el('a', { class: 'btn primary', href: `tel:${live.phone}` }, c.callRider(name)));
  // A public page for a person who may be hurt: real-world advice is correct here even on a TEST backend.
  actions.append(el('a', { class: 'btn sos', href: 'tel:1122' }, c.call1122));
  main.append(actions);
  if (live.lat !== null && live.lng !== null) {
    main.append(el('a', { class: 'btn secondary', href: mapsLink(live.lat, live.lng), target: '_blank', rel: 'noopener' }, c.openMaps));
    $('map').style.display = 'block';
    ensureMap(live.lat, live.lng);
  } else {
    $('map').style.display = 'none';
  }

  const replies = el('div', { class: 'card' });
  replies.append(el('h2', {}, c.replyTitle));
  const row = el('div', { class: 'row three' });
  for (const r of REPLIES) {
    const b = el('button', { class: `btn ${live.replyStatus === r ? 'primary' : 'secondary'}`, 'aria-pressed': String(live.replyStatus === r) }, c.replies[r]);
    b.addEventListener('click', () => void sendReply(r));
    row.append(b);
  }
  replies.append(row);
  if (replyNote) replies.append(el('p', { class: 'muted', role: 'status' }, replyNote));
  main.append(replies);
}

async function load() {
  if (!cfg) {
    failed = 'not_configured';
    return render();
  }
  if (!token) {
    failed = 'not_found';
    return render();
  }
  let signalLost = false;
  try {
    const res = await fetch(liveTrackEndpoint(cfg, token), { cache: 'no-store' });
    offline = false;
    if (res.status === 404 || res.status === 400) failed = 'not_found';
    else if (res.status === 410) {
      const b = (await res.json()) as { reason?: 'resolved' | 'timeout'; resolvedAt?: string | null; displayName?: string };
      ended = { reason: b.reason === 'resolved' ? 'resolved' : 'timeout', resolvedAt: b.resolvedAt ?? null, displayName: b.displayName ?? '' };
    } else if (res.ok) {
      live = (await res.json()) as Live;
      signalLost = formatUpdatedAgo(live.lastSeenAt ? Date.parse(live.lastSeenAt) : null, Date.now()).signalLost;
    }
  } catch {
    offline = true;
  }
  render();
  if (!failed && !ended) timer = setTimeout(() => void load(), pollDelayMs(signalLost || offline));
}

async function sendReply(r: ReplyKind) {
  if (!cfg || !live) return;
  try {
    const res = await fetch(liveTrackEndpoint(cfg, token), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reply: r }),
    });
    if (!res.ok) throw new Error(String(res.status));
    live = { ...live, replyStatus: r };
    replyNote = COPY[lang].replySent;
  } catch {
    replyNote = COPY[lang].replyFailed;
  }
  render();
}

$('lang-btn').addEventListener('click', () => {
  lang = lang === 'en' ? 'ur' : 'en';
  render();
});
// keep "updated N s ago" honest between polls
setInterval(() => live && !ended && render(), 5000);
window.addEventListener('online', () => {
  if (timer) clearTimeout(timer);
  w.__mapReady = () => render(); // the map script arrived after the first render
void load();
});
w.__mapReady = () => render(); // the map script arrived after the first render
void load();
