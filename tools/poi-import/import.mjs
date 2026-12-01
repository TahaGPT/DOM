#!/usr/bin/env node
// F5.1 — fill the places table from OpenStreetMap (Overpass API) for one area.
//   node tools/poi-import/import.mjs --bbox=33.55,72.9,33.95,73.45 [--dry-run]
// bbox = south,west,north,east. Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment (never in the repo).
// For the whole of Pakistan use the Geofabrik extract + osmium and feed the same functions; Overpass suits city-sized areas.
import { categorize, isEmergency } from '../../supabase/functions/_shared/poi/categorize.ts';
import { dedupe } from '../../supabase/functions/_shared/poi/dedupe.ts';
import { cleanName, toE164 } from '../../supabase/functions/_shared/poi/normalize.ts';

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const dry = process.argv.includes('--dry-run');
const bbox = arg('bbox');
if (!bbox || bbox.split(',').length !== 4) {
  console.error('usage: import.mjs --bbox=south,west,north,east [--dry-run]');
  process.exit(2);
}
const OVERPASS = process.env.OVERPASS_URL ?? 'https://overpass-api.de/api/interpreter';

const query = `[out:json][timeout:120];(
 nwr["amenity"~"^(fuel|charging_station|hospital|clinic|police)$"](${bbox});
 nwr["shop"~"^(tyres|motorcycle_repair|motorcycle|car_repair)$"](${bbox});
 nwr["craft"="mechanic"](${bbox});
 nwr["service:vehicle:tyres"="yes"](${bbox});
);out center tags;`;

// Overpass is shared and often busy (502/504/429): try a few times with a pause
let res;
for (let attempt = 1; attempt <= 4; attempt++) {
  res = await fetch(OVERPASS, { method: 'POST', headers: { 'user-agent': 'dom-poi-import/0.1', accept: 'application/json' }, body: new URLSearchParams({ data: query }) });
  if (res.ok || ![429, 502, 503, 504].includes(res.status)) break;
  console.error(`Overpass answered ${res.status}, retrying (${attempt}/4)…`);
  await new Promise((r) => setTimeout(r, attempt * 8000));
}
if (!res.ok) throw new Error(`Overpass answered ${res.status}`);
const { elements } = await res.json();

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
  });
}
const places = dedupe(found);
const byCat = places.reduce((m, p) => ({ ...m, [p.category]: (m[p.category] ?? 0) + 1 }), {});
console.log(`read ${elements.length} map objects → ${places.length} places`, byCat);
if (dry) process.exit(0);

// --sql=FILE: write an upsert script instead of calling the API (run it with `supabase db query --remote -f FILE`; no key needed here)
const sqlOut = arg('sql');
if (sqlOut) {
  const q = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
  const lines = places.map((p) => `(${q(p.category)},${q(p.name)},${q(p.phone)},${q(p.address)},${q(p.openingHours)},extensions.st_setsrid(extensions.st_makepoint(${p.lng},${p.lat}),4326)::extensions.geography,'osm',${q(p.sourceId)},now(),'active',${p.emergency})`);
  const { writeFileSync } = await import('node:fs');
  writeFileSync(sqlOut, `insert into public.pois (category,name,phone,address,opening_hours,location,source,source_id,verified_at,status,emergency) values\n${lines.join(',\n')}\non conflict (source,source_id) do update set name=excluded.name,phone=excluded.phone,address=excluded.address,opening_hours=excluded.opening_hours,location=excluded.location,verified_at=excluded.verified_at,status='active',emergency=excluded.emergency;\n`);
  console.log(`wrote ${places.length} places to ${sqlOut}`);
  process.exit(0);
}

const base = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!base || !key) throw new Error('set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
const headers = { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' };
const started = new Date().toISOString();
const rows = places.map((p) => ({
  category: p.category, name: p.name, phone: p.phone, address: p.address, opening_hours: p.openingHours,
  location: `SRID=4326;POINT(${p.lng} ${p.lat})`, source: p.source, source_id: p.sourceId,
  verified_at: started, status: 'active', emergency: p.emergency,
}));
for (let i = 0; i < rows.length; i += 500) {
  const r = await fetch(`${base}/rest/v1/pois?on_conflict=source,source_id`, {
    method: 'POST', headers: { ...headers, prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows.slice(i, i + 500)),
  });
  if (!r.ok) throw new Error(`upsert failed: ${r.status} ${await r.text()}`);
}
// anything OSM-sourced inside this area that was not seen again is marked stale (deleted after two missed imports by a later job)
const [s, w, n, e] = bbox.split(',').map(Number);
const stale = await fetch(`${base}/rest/v1/rpc/poi_mark_stale`, {
  method: 'POST', headers, body: JSON.stringify({ p_source: 'osm', p_before: started, p_min_lng: w, p_min_lat: s, p_max_lng: e, p_max_lat: n }),
});
const marked = stale.ok ? await stale.json() : 0;
await fetch(`${base}/rest/v1/poi_import_runs`, { method: 'POST', headers, body: JSON.stringify({ source: 'osm', finished_at: new Date().toISOString(), inserted: rows.length, marked_stale: marked, note: bbox }) });
console.log(`stored ${rows.length} places, marked ${marked} stale`);
