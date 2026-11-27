import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { haversineMeters } from '../geo.ts';
import { bearingDeg, makeRoute, pointAlong } from '../route.ts';
import { createFakeClock, createReplay, MAX_SPEED } from '../sim/replay.ts';
import { BotConvoy } from '../sim/botConvoy.ts';
import { gpxToFixes } from '../sim/gpx.ts';
import { gpsFixtures, sensorFixtures, traceLength } from '../sim/generate.ts';
import { ROUTES } from '../sim/routes.ts';
import type { GpsFix } from '../sim/types.ts';

const FIXTURES = path.join(import.meta.dirname, '..', '..', 'fixtures');

test('bearing: north 0°, east 90°', () => {
  assert.ok(Math.abs(bearingDeg({ lat: 33, lng: 73 }, { lat: 34, lng: 73 })) < 0.01);
  assert.ok(Math.abs(bearingDeg({ lat: 0, lng: 73 }, { lat: 0, lng: 74 }) - 90) < 0.01);
});

test('pointAlong interpolates, clamps to both ends and gives the segment heading', () => {
  const r = makeRoute([{ lat: 0, lng: 0 }, { lat: 0, lng: 0.01 }, { lat: 0.01, lng: 0.01 }]);
  const mid = pointAlong(r, r.cum[1]! / 2);
  assert.ok(Math.abs(mid.lng - 0.005) < 1e-9);
  assert.ok(Math.abs(mid.heading - 90) < 0.01);
  assert.deepEqual([pointAlong(r, -50).lat, pointAlong(r, -50).lng], [0, 0]);
  assert.ok(Math.abs(pointAlong(r, r.length + 99).lat - 0.01) < 1e-12);
});

// --- replay ------------------------------------------------------------------------------------------------------
const pts = [0, 1000, 2000, 5000].map((t, i) => ({ t, i }));

test('replay emits in order at 1× with the original gaps, re-based to the wall clock', () => {
  const clock = createFakeClock(1_000_000);
  const got: { t: number; i: number }[] = [];
  const rp = createReplay(pts, { clock, onSample: (s) => got.push(s) });
  rp.start();
  assert.equal(got.length, 1);
  clock.advance(999);
  assert.equal(got.length, 1);
  clock.advance(1);
  assert.equal(got.length, 2);
  clock.advance(4000);
  assert.deepEqual(got.map((g) => g.t), [1_000_000, 1_001_000, 1_002_000, 1_005_000]);
  assert.equal(rp.running, false);
});

test('10× speed compresses the gaps; samples keep simulated time', () => {
  const clock = createFakeClock(0);
  const got: number[] = [];
  createReplay(pts, { clock, speed: 10, onSample: (s) => got.push(s.t) }).start();
  clock.advance(500); // 5 s of trace in 0.5 s
  assert.deepEqual(got, [0, 1000, 2000, 5000]);
});

test('stop() halts, start() resumes where it left off; speed clamps to 1–20×', () => {
  const clock = createFakeClock(0);
  const got: number[] = [];
  const rp = createReplay(pts, { clock, onSample: (s) => got.push(s.i) });
  rp.start();
  clock.advance(1000);
  rp.stop();
  clock.advance(60_000);
  assert.deepEqual(got, [0, 1]);
  rp.start();
  assert.deepEqual(got, [0, 1, 2]);
  rp.setSpeed(500);
  assert.equal(rp.speed, MAX_SPEED);
  rp.setSpeed(0);
  assert.equal(rp.speed, 1);
});

test('loop restarts with simulated time still increasing; out-of-order input is rejected', () => {
  const clock = createFakeClock(0);
  const got: number[] = [];
  createReplay(pts, { clock, loop: true, speed: 20, onSample: (s) => got.push(s.t) }).start();
  clock.advance(1000);
  assert.ok(got.length > 4);
  for (let i = 1; i < got.length; i++) assert.ok(got[i]! > got[i - 1]!);
  assert.throws(() => createReplay([{ t: 5 }, { t: 1 }], { onSample: () => {} }), /out of order/);
});

// --- bots --------------------------------------------------------------------------------------------------------
const along = (c: BotConvoy, id: number) => c.states().find((s) => s.id === id)!.progress;

test('bots ride in a column at the set spacing and advance with time', () => {
  const c = new BotConvoy(ROUTES['isb-murree'], { count: 4, speedKmh: 36, spacingM: 100 });
  assert.deepEqual(c.states().map((s) => Math.round(s.progress)), [300, 200, 100, 0]);
  c.tick(10_000); // 10 m/s × 10 s
  assert.deepEqual(c.states().map((s) => Math.round(s.progress)), [400, 300, 200, 100]);
});

test('fallBehind(2, 1500) places bot 2 ≈ 1500 m further back along the route and holds the gap', () => {
  const c = new BotConvoy(ROUTES['isb-murree'], { count: 4, speedKmh: 50, spacingM: 100, startM: 3000 });
  const before = along(c, 2);
  c.fallBehind(2, 1500);
  assert.equal(Math.round(before - along(c, 2)), 1500);
  c.tick(60_000);
  assert.equal(Math.round(along(c, 1) - along(c, 2)), 1600);
  c.regroup(2);
  assert.equal(Math.round(along(c, 1) - along(c, 2)), 100);
});

test('goSilent stops broadcasts, crash freezes the bot with speed 0, surgeAhead moves it forward', () => {
  const c = new BotConvoy(ROUTES['isb-city'], { count: 3, spacingM: 50 });
  c.goSilent(3);
  assert.deepEqual(c.broadcasts().map((b) => b.id), [1, 2]);
  c.resume(3);
  assert.equal(c.broadcasts().length, 3);
  c.crash(2);
  const at = along(c, 2);
  c.tick(30_000);
  assert.equal(along(c, 2), at);
  assert.equal(c.states()[1]!.speed, 0);
  assert.equal(c.states()[1]!.crashed, true);
  const lead = along(c, 1);
  c.surgeAhead(1, 700);
  assert.equal(Math.round(along(c, 1) - lead), 700);
  assert.throws(() => c.fallBehind(9, 10), /no bot 9/);
});

// --- GPX -----------------------------------------------------------------------------------------------------------
const GPX = `<?xml version="1.0"?><gpx version="1.1"><trk><trkseg>
<trkpt lat="33.7000" lon="73.0600"><ele>540</ele><time>2026-11-01T06:00:00Z</time></trkpt>
<trkpt lat="33.7001" lon="73.0600"><ele>541</ele><time>2026-11-01T06:00:01Z</time></trkpt>
<trkpt lat="33.7002" lon="73.0600"><time>2026-11-01T06:00:02Z</time></trkpt>
<trkpt lat="33.7002" lon="73.0601"><time>2026-11-01T06:00:04Z</time></trkpt>
</trkseg></trk></gpx>`;

test('GPX converts with relative time, computed speed (m/s) and heading', () => {
  const f = gpxToFixes(GPX);
  assert.deepEqual(f.map((x) => x.t), [0, 1000, 2000, 4000]);
  assert.ok(Math.abs(f[1]!.speed - 11.1) < 0.2, `~11.1 m/s, got ${f[1]!.speed}`);
  assert.ok(f[1]!.heading < 1 || f[1]!.heading > 359, 'heading north');
  assert.ok(Math.abs(f[3]!.heading - 90) < 1, 'heading east');
  assert.equal(f[0]!.alt, 540);
  assert.equal(f[2]!.alt, undefined);
  assert.throws(() => gpxToFixes('<gpx></gpx>'), /at least 2/);
});

// --- fixtures ------------------------------------------------------------------------------------------------------
const timeOrdered = (f: GpsFix[]) => f.every((x, i) => i === 0 || x.t > f[i - 1]!.t);

test('committed fixtures match the generator (run `pnpm --filter @dom/engine build:fixtures`)', () => {
  for (const f of gpsFixtures()) assert.deepEqual(JSON.parse(readFileSync(path.join(FIXTURES, 'gps', `${f.name}.json`), 'utf8')), JSON.parse(JSON.stringify(f)), f.name);
  for (const f of sensorFixtures()) assert.deepEqual(JSON.parse(readFileSync(path.join(FIXTURES, 'sensors', `${f.name}.json`), 'utf8')), JSON.parse(JSON.stringify(f)), f.name);
});

test('GPS fixtures are realistic: time-ordered, ~1 Hz, trace length ≈ route, no teleports', () => {
  for (const f of gpsFixtures()) {
    assert.ok(timeOrdered(f.fixes), f.name);
    for (let i = 1; i < f.fixes.length; i++) {
      const a = f.fixes[i - 1]!;
      const b = f.fixes[i]!;
      const jump = haversineMeters(a, b);
      const dt = (b.t - a.t) / 1000;
      assert.ok(jump / dt < 40, `${f.name}: ${(jump / dt).toFixed(1)} m/s at ${i}`); // < 144 km/h
    }
  }
  const murree = gpsFixtures()[0]!;
  const route = makeRoute(ROUTES['isb-murree']).length;
  assert.ok(Math.abs(traceLength(murree.fixes) - route) / route < 0.05, 'within 5 % of the route');
});

test('city-commute has real stops (speed 0 for ≥ 20 s) and tunnel has a ≥ 40 s gap', () => {
  const [, city, , tunnel] = gpsFixtures() as [unknown, ReturnType<typeof gpsFixtures>[number], unknown, ReturnType<typeof gpsFixtures>[number]];
  let run = 0;
  let longest = 0;
  for (const f of city.fixes) {
    run = f.speed < 0.3 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  assert.ok(longest >= 20, `longest stop ${longest}s`);
  const gaps = tunnel.fixes.slice(1).map((f, i) => f.t - tunnel.fixes[i]!.t);
  assert.ok(Math.max(...gaps) >= 40_000);
});

test('sensor fixtures: 50 Hz, lowside has a big impact then GPS speed 0; pothole keeps speed', () => {
  const [lowside, pothole, dropped] = sensorFixtures() as [ReturnType<typeof sensorFixtures>[number], ReturnType<typeof sensorFixtures>[number], ReturnType<typeof sensorFixtures>[number]];
  for (const f of [lowside, pothole, dropped]) assert.equal(f.motion[1]!.t - f.motion[0]!.t, 20);
  const peak = (f: typeof lowside) => Math.max(...f.motion.map((m) => Math.hypot(m.ax, m.ay, m.az)));
  assert.ok(peak(lowside) > 4.5);
  assert.equal(lowside.gps.at(-1)!.speed, 0);
  assert.ok(pothole.gps.at(-1)!.speed > 10);
  assert.ok(dropped.gps.every((g) => g.speed === 0));
  assert.deepEqual([lowside.expect, pothole.expect, dropped.expect], ['crash', 'no-crash', 'no-crash']);
  assert.ok(readdirSync(path.join(FIXTURES, 'sensors')).length >= 3);
});
