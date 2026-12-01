#!/usr/bin/env node
// F5.1 — fill the places table from OpenStreetMap (Overpass API).
//   node tools/poi-import/import.mjs --bbox=S,W,N,E [--dry-run | --sql=FILE]        one area
//   node tools/poi-import/import.mjs --pakistan --out=DIR                           the whole country as DIR/tile-N.sql, tile by tile
// Without --dry-run/--sql/--out it writes through the API: needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment (never in the repo).
// SQL files are loaded with `supabase db query --remote -f FILE`, which needs no key here.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { categorize, isEmergency, placeNote } from '../../supabase/functions/_shared/poi/categorize.ts';
import { dedupe } from '../../supabase/functions/_shared/poi/dedupe.ts';
import { cleanName, toE164 } from '../../supabase/functions/_shared/poi/normalize.ts';

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const flag = (n) => process.argv.includes(`--${n}`);
const OVERPASS = process.env.OVERPASS_URL ?? 'https://overpass-api.de/api/interpreter';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// the country area keeps Indian, Iranian and Afghan places out of a rectangle that crosses the border
const queryFor = (bbox) => `[out:json][timeout:240];area["ISO3166-1"="PK"]["boundary"="administrative"]["admin_level"="2"]->.pk;(
 nwr["amenity"~"^(fuel|charging_station|hospital|clinic|police)$"](area.pk)(${bbox});
 nwr["shop"~"^(tyres|motorcycle_repair|motorcycle|car_repair)$"](area.pk)(${bbox});
 nwr["craft"="mechanic"](area.pk)(${bbox});
 nwr["service:vehicle:tyres"="yes"](area.pk)(${bbox});
 nwr["name"~"puncture|tyre|tire|پنکچر|ٹائر",i][!"amenity"](area.pk)(${bbox});
);out center meta;`;

async function overpass(bbox, maxAttempts = 8) {
  // Overpass is shared and often busy (429/502/503/504): try a few times with a growing pause
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let res;
    try {
      res = await fetch(OVERPASS, { method: 'POST', headers: { 'user-agent': 'dom-poi-import/0.1', accept: 'application/json' }, body: new URLSearchParams({ data: queryFor(bbox) }) });
    } catch (e) {
      // the shared server can take longer than Node waits for a reply: that is a retry, then a smaller area, not a crash
      console.error(`  no answer for ${bbox} (${e.cause?.code ?? e.message}), attempt ${attempt}/${maxAttempts}`);
      if (attempt === maxAttempts) throw e;
      await sleep(attempt * 5000);
      continue;
    }
    if (res.ok) {
      const body = await res.json();
      // Overpass reports a timeout or memory limit as 200 + a remark: an incomplete tile must not pass as a finished one
      if (!/error/i.test(body.remark ?? '')) return body.elements;
      console.error(`  ${body.remark}`);
      await sleep(attempt * 10000);
      continue;
    }
    if (![429, 502, 503, 504].includes(res.status)) throw new Error(`Overpass answered ${res.status}`);
    console.error(`  Overpass answered ${res.status}, retrying (${attempt}/8)…`);
    await sleep(attempt * 10000);
  }
  throw new Error('Overpass stayed busy');
}

/** One area; if the server cannot answer for it (too big), ask for its four quarters and combine them. */
async function collect(bbox, depth = 0) {
  const [s, w, n, e] = bbox.split(',').map(Number);
  try {
    return toPlaces(await overpass(bbox, depth === 0 ? 3 : 4));
  } catch (err) {
    if (depth >= 2) throw err;
    console.error(`  splitting ${bbox} into four`);
    const ms = (s + n) / 2;
    const mw = (w + e) / 2;
    const parts = [[s, w, ms, mw], [s, mw, ms, e], [ms, w, n, mw], [ms, mw, n, e]].map((b) => b.map((x) => x.toFixed(3)).join(','));
    const all = [];
    for (const p of parts) all.push(...(await collect(p, depth + 1)));
    return dedupe(all);
  }
}

function toPlaces(elements) {
  const found = [];
  for (const el of elements) {
    const tags = el.tags ?? {};
    const category = categorize(tags);
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    const name = cleanName(tags.name ?? tags.brand ?? tags.operator);
    if (!category || lat == null || lng == null || !name) continue;
    found.push({
      source: 'osm', sourceId: `${el.type}/${el.id}`, category, name, lat, lng,
      phone: toE164(tags.phone ?? tags['contact:phone'] ?? tags['contact:mobile']),
      address: [tags['addr:street'], tags['addr:suburb'] ?? tags['addr:city']].filter(Boolean).join(', ').slice(0, 200) || null,
      openingHours: tags.opening_hours?.slice(0, 300) ?? null,
      emergency: isEmergency(tags),
      note: placeNote(tags),
      verifiedAt: el.timestamp,
    });
  }
  return dedupe(found);
}

const q = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
function sqlFor(places) {
  const rows = places.map((p) => `(${q(p.category)},${q(p.name)},${q(p.phone)},${q(p.address)},${q(p.openingHours)},${q(p.note)},extensions.st_setsrid(extensions.st_makepoint(${p.lng},${p.lat}),4326)::extensions.geography,'osm',${q(p.sourceId)},${q(p.verifiedAt)},'active',${p.emergency})`);
  return `insert into public.pois (category,name,phone,address,opening_hours,note,location,source,source_id,verified_at,status,emergency) values\n${rows.join(',\n')}\non conflict (source,source_id) do update set category=excluded.category,name=excluded.name,phone=excluded.phone,address=excluded.address,opening_hours=excluded.opening_hours,note=excluded.note,location=excluded.location,verified_at=excluded.verified_at,status='active',emergency=excluded.emergency;\n`;
}
const tally = (places) => places.reduce((m, p) => ({ ...m, [p.category]: (m[p.category] ?? 0) + 1 }), {});

if (flag('pakistan')) {
  // 2.5° tiles over the country's bounding box; tiles with nothing in them (sea, other countries) simply produce no file
  const out = arg('out');
  if (!out) throw new Error('--out=DIR is required with --pakistan');
  mkdirSync(out, { recursive: true });
  const STEP = 2.5;
  let n = 0;
  let total = 0;
  for (let s = 23.5; s < 37.2; s += STEP) {
    for (let w = 60.8; w < 77.9; w += STEP) {
      const bbox = `${s.toFixed(2)},${w.toFixed(2)},${Math.min(s + STEP, 37.2).toFixed(2)},${Math.min(w + STEP, 77.9).toFixed(2)}`;
      const name = `${out}/tile-${s}_${w.toFixed(1)}`;
      if (existsSync(`${name}.done`)) continue; // a re-run resumes where the last one stopped
      const places = await collect(bbox);
      console.log(`tile ${bbox}: ${places.length}`, tally(places));
      if (places.length > 0) writeFileSync(`${name}.sql`, sqlFor(places));
      n++;
      writeFileSync(`${name}.done`, '');
      total += places.length;
      await sleep(3000); // be polite to the shared server
    }
  }
  console.log(`done: ${total} places in ${n} tiles in ${out}`);
  process.exit(0);
}

const bbox = arg('bbox');
if (!bbox || bbox.split(',').length !== 4) {
  console.error('usage: import.mjs --bbox=south,west,north,east [--dry-run | --sql=FILE]   or   --pakistan --out=DIR');
  process.exit(2);
}
const places = await collect(bbox);
console.log(`${places.length} places`, tally(places));
if (flag('dry-run')) process.exit(0);
if (arg('sql')) {
  writeFileSync(arg('sql'), sqlFor(places));
  console.log(`wrote ${arg('sql')}`);
  process.exit(0);
}

const base = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!base || !key) throw new Error('set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
const headers = { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' };
const started = new Date().toISOString();
const rows = places.map((p) => ({
  category: p.category, name: p.name, phone: p.phone, address: p.address, opening_hours: p.openingHours, note: p.note,
  location: `SRID=4326;POINT(${p.lng} ${p.lat})`, source: p.source, source_id: p.sourceId, verified_at: p.verifiedAt, status: 'active', emergency: p.emergency,
}));
for (let i = 0; i < rows.length; i += 500) {
  const r = await fetch(`${base}/rest/v1/pois?on_conflict=source,source_id`, { method: 'POST', headers: { ...headers, prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows.slice(i, i + 500)) });
  if (!r.ok) throw new Error(`upsert failed: ${r.status} ${await r.text()}`);
}
await fetch(`${base}/rest/v1/poi_import_runs`, { method: 'POST', headers, body: JSON.stringify({ source: 'osm', finished_at: new Date().toISOString(), inserted: rows.length, note: bbox }) });
console.log(`stored ${rows.length} places`);
