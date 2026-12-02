/**
 * Family Beacon page (F7.7): <LIVE_BASE_URL>/beacon.html?t=<token>. Calm on purpose: where the rider is, how fresh that is,
 * how far they are from where they are going, and a clear "reached safely" once they arrive. No replies, no alarms.
 * Reads the beacon-track Edge Function every 15 s. After the beacon ends or the rider arrives no position is shown at all.
 */
import { parseToken, readConfig } from './liveLogic.ts';
import { BEACON_POLL_MS, BEACON_POLL_SLOW_MS, COPY, beaconEndpoint, clockText, distanceKm, movementOf, type BeaconEnd, type BeaconView } from './beaconLogic.ts';
import { formatUpdatedAgo } from './staleness.ts';

type Lang = 'en' | 'ur';
type MapLib = {
  Map: new (o: Record<string, unknown>) => { setCenter: (c: [number, number]) => void; fitBounds: (b: unknown, o?: unknown) => void };
  Marker: new (o?: Record<string, unknown>) => { setLngLat: (c: [number, number]) => { addTo: (m: unknown) => unknown } };
};
const w = window as unknown as { DOM_CONFIG?: Record<string, string>; maplibregl?: MapLib; __mapReady?: () => void };
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const cfg = readConfig(w);
const token = parseToken(location.search, location.pathname);
let lang: Lang = new URLSearchParams(location.search).get('lang') === 'ur' ? 'ur' : 'en';
let view: BeaconView | null = null;
let ended: BeaconEnd | null = null;
let failed: 'not_found' | 'not_configured' | null = null;
let offline = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let map: InstanceType<MapLib['Map']> | null = null;
let riderMarker: InstanceType<MapLib['Marker']> | null = null;
let destMarker: InstanceType<MapLib['Marker']> | null = null;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text; // textContent only: server text is never injected as HTML
  return e;
}

function showMap(lat: number, lng: number, dest: { lat: number | null; lng: number | null } | null) {
  const gl = w.maplibregl;
  if (!gl) return;
  $('map').style.display = 'block';
  if (!map) {
    map = new gl.Map({
      container: 'map', center: [lng, lat], zoom: 13, attributionControl: true,
      style: { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap contributors' } }, layers: [{ id: 'osm', type: 'raster', source: 'osm' }] },
    });
    riderMarker = new gl.Marker({ color: '#FC6B05' });
    destMarker = new gl.Marker({ color: '#30D158' });
  }
  (riderMarker!.setLngLat([lng, lat]) as { addTo: (m: unknown) => unknown }).addTo(map);
  if (dest && dest.lat !== null && dest.lng !== null) (destMarker!.setLngLat([dest.lng, dest.lat]) as { addTo: (m: unknown) => unknown }).addTo(map);
  map.setCenter([lng, lat]);
}

function render() {
  const c = COPY[lang];
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
  $('title').textContent = c.title;
  $('test-flag').style.display = cfg && cfg.appEnv !== 'prod' ? 'block' : 'none';
  $('test-flag').textContent = lang === 'ur' ? 'ٹیسٹ' : 'TEST';
  const main = $('content');
  main.replaceChildren();
  const hideMap = () => { $('map').style.display = 'none'; };

  if (failed) { hideMap(); main.append(el('div', { class: 'card' }, failed === 'not_found' ? c.notFound : c.notConfigured)); return; }
  if (ended) { hideMap(); main.append(el('div', { class: 'card', role: 'status' }, ended.reason === 'stopped' ? c.endedStopped(ended.displayName) : c.endedTimeout(ended.displayName))); return; }
  if (!view) { main.append(el('div', { class: 'card' }, c.loading)); return; }

  if (view.status === 'arrived') {
    hideMap();
    main.append(el('div', { class: 'card ok-card', role: 'status', 'aria-live': 'polite' }, c.arrived(view.displayName, view.destination?.label ?? null, clockText(view.arrivedAt))));
    return;
  }

  const card = el('div', { class: 'card', role: 'status', 'aria-live': 'polite' });
  card.append(el('h1', {}, c.sharing(view.displayName)));
  if (view.destination) card.append(el('p', {}, c.toward(view.destination.label)));
  const lastMs = view.lastSeenAt ? Date.parse(view.lastSeenAt) : null;
  const ago = formatUpdatedAgo(lastMs, Date.now(), lang);
  card.append(el('p', { class: ago.signalLost ? 'warn' : 'muted' }, view.lat === null ? c.noPosition : ago.text));
  const mv = movementOf(view.speedKmh);
  if (mv && view.lat !== null) card.append(el('p', { class: 'muted' }, mv.moving ? c.moving(mv.kmh) : c.stopped));
  if (view.lat !== null && view.lng !== null && view.destination?.lat != null && view.destination.lng != null) {
    card.append(el('p', { class: 'muted' }, c.away(distanceKm(view.lat, view.lng, view.destination.lat, view.destination.lng).toFixed(0), view.destination.label)));
  }
  if (view.battery !== null) card.append(el('p', { class: 'muted' }, c.battery(view.battery)));
  if (offline) card.append(el('p', { class: 'warn' }, c.offline));
  main.append(card);
  if (view.lat !== null && view.lng !== null) {
    showMap(view.lat, view.lng, view.destination);
    main.append(el('a', { class: 'btn secondary', href: `https://www.google.com/maps/search/?api=1&query=${view.lat},${view.lng}`, target: '_blank', rel: 'noopener' }, c.openMaps));
  } else hideMap();
  main.append(el('p', { class: 'muted note' }, c.note));
  main.append(el('a', { class: 'btn sos', href: 'tel:1122' }, c.call1122));
}

async function load() {
  if (!cfg) { failed = 'not_configured'; return render(); }
  if (!token) { failed = 'not_found'; return render(); }
  let slow = false;
  try {
    const res = await fetch(beaconEndpoint(cfg.supabaseUrl, token), { cache: 'no-store' });
    offline = false;
    if (res.status === 404 || res.status === 400) failed = 'not_found';
    else if (res.status === 410) {
      const b = (await res.json()) as { reason?: 'stopped' | 'timeout'; displayName?: string };
      ended = { reason: b.reason === 'stopped' ? 'stopped' : 'timeout', displayName: b.displayName ?? '' };
    } else if (res.ok) {
      view = (await res.json()) as BeaconView;
      slow = view.status === 'active' && formatUpdatedAgo(view.lastSeenAt ? Date.parse(view.lastSeenAt) : null, Date.now()).signalLost;
    }
  } catch {
    offline = true;
    slow = true;
  }
  render();
  // an arrived beacon is final: no need to keep asking
  if (!failed && !ended && view?.status !== 'arrived') timer = setTimeout(() => void load(), slow ? BEACON_POLL_SLOW_MS : BEACON_POLL_MS);
}

$('lang-btn').addEventListener('click', () => { lang = lang === 'en' ? 'ur' : 'en'; render(); });
setInterval(() => view && !ended && view.status === 'active' && render(), 5000); // keep "updated N s ago" honest between polls
window.addEventListener('online', () => { if (timer) clearTimeout(timer); void load(); });
w.__mapReady = () => render();
void load();
