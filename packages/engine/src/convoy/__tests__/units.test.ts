import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRoute, pointAlong } from '../../route.ts';
import { ROUTES } from '../../sim/routes.ts';
import { buildBreadcrumb, projectOnRoute } from '../progress.ts';
import { findPack } from '../pack.ts';
import { exitThreshold, gapThreshold } from '../threshold.ts';
import { createConvoyTracker, type RiderReading } from '../riderState.ts';
import { createAlertDecider, shortDistance, spokenDistance } from '../alerts.ts';

const route = makeRoute(ROUTES['isb-murree']);

test('progress: a point on the route maps back to its distance; along-route distance grows monotonically', () => {
  let prev = -1;
  for (let m = 0; m <= route.length; m += 500) {
    const p = projectOnRoute(route, pointAlong(route, m));
    assert.ok(Math.abs(p.s - m) < 2, `at ${m} got ${p.s}`);
    assert.equal(p.offRoute, false);
    assert.ok(p.s > prev);
    prev = p.s;
  }
});

test('progress: 150 m away is still on the road, 400 m away is off route', () => {
  const on = pointAlong(route, 5000);
  const near = { lat: on.lat + 0.0012, lng: on.lng }; // ~133 m
  const far = { lat: on.lat + 0.0036, lng: on.lng }; // ~400 m
  assert.equal(projectOnRoute(route, near).offRoute, false);
  assert.equal(projectOnRoute(route, far).offRoute, true);
});

test('breadcrumb from a leader trail follows the route within 10 % of the length', () => {
  const trail = Array.from({ length: 400 }, (_, i) => pointAlong(route, i * 25));
  const crumb = buildBreadcrumb(trail)!;
  assert.ok(Math.abs(crumb.length - 9975) / 9975 < 0.1);
  assert.equal(buildBreadcrumb([trail[0]!]), null);
});

test('pack: largest cluster wins, a tie goes to the Lead, one rider is the pack', () => {
  const r = (id: string, s: number) => ({ id, s });
  assert.deepEqual(findPack([r('a', 0), r('b', 100), r('c', 200), r('d', 2000)])!.ids, ['a', 'b', 'c']);
  assert.deepEqual(findPack([r('a', 0), r('b', 100), r('c', 3000), r('d', 3100)], 'c')!.ids, ['c', 'd']);
  assert.deepEqual(findPack([r('a', 0), r('b', 100), r('c', 3000), r('d', 3100)], null)!.ids, ['a', 'b']);
  assert.deepEqual(findPack([r('a', 42)])!.ids, ['a']);
  assert.equal(findPack([]), null);
});

test('threshold: 1 km floor, one minute of riding above it, exit at 60 %', () => {
  assert.equal(gapThreshold(5), 1000);
  assert.equal(gapThreshold(25), 1500);
  assert.equal(exitThreshold(25), 900);
});

const rd = (id: string, s: number | null, ageMs = 0, speed = 14): RiderReading => ({ id, s, ageMs, speed });
const pack = (extra: RiderReading[]) => [rd('a', 5000), rd('b', 5100), rd('c', 5200), ...extra];

test('state: needs 20 s beyond the threshold, then leaves only below 60 % (no flapping)', () => {
  const t = createConvoyTracker();
  let now = 0;
  const step = (gap: number) => t.update((now += 1000), pack([rd('x', 5000 - gap)])).riders.find((r) => r.id === 'x')!;
  for (let i = 0; i < 19; i++) assert.equal(step(1100).state, 'with_pack');
  assert.equal(step(1100).state, 'with_pack'); // 19 s of sustain so far
  assert.equal(step(1100).state, 'behind');
  // oscillating between 0.7T and T never clears it, and never re-triggers
  for (let i = 0; i < 40; i++) assert.equal(step(i % 2 ? 1000 : 700).state, 'behind');
  assert.equal(step(500).state, 'with_pack');
  // a brief dip over the line (< 20 s) is ignored
  for (let i = 0; i < 10; i++) assert.equal(step(1200).state, 'with_pack');
  assert.equal(step(300).state, 'with_pack');
});

test('state: no position for 60 s is signal_lost, and that wins over behind', () => {
  const t = createConvoyTracker();
  let now = 0;
  for (let i = 0; i < 30; i++) t.update((now += 1000), pack([rd('x', 3500)]));
  assert.equal(t.update((now += 1000), pack([rd('x', 3500)])).riders.at(-1)!.state, 'behind');
  assert.equal(t.update((now += 1000), pack([rd('x', 3500, 61_000)])).riders.at(-1)!.state, 'signal_lost');
  assert.equal(t.update((now += 1000), pack([rd('x', null, 5000)])).riders.at(-1)!.state, 'signal_lost');
});

test('state: stopped off the pack for 2 minutes; an incident wins over everything', () => {
  const inc = new Set<string>();
  const t = createConvoyTracker({ incidents: () => inc });
  let now = 0;
  let st = 'with_pack';
  for (let i = 0; i < 130; i++) st = t.update((now += 1000), pack([rd('x', 3500, 0, 0)])).riders.at(-1)!.state;
  assert.equal(st, 'stopped_offpack');
  inc.add('x');
  assert.equal(t.update((now += 1000), pack([rd('x', 3500, 0, 0)])).riders.at(-1)!.state, 'incident');
  inc.clear();
  assert.notEqual(t.update((now += 1000), pack([rd('x', 5100, 0, 14)])).riders.at(-1)!.state, 'incident');
});

test('alerts: distances are spoken in rounded words', () => {
  assert.equal(spokenDistance(1400), '1.4 kilometres');
  assert.equal(spokenDistance(2000), '2 kilometres');
  assert.equal(spokenDistance(1000), '1 kilometre');
  assert.equal(spokenDistance(830), '800 metres');
  assert.equal(shortDistance(1540), '1.5 km');
});

const st = (id: string, state: string, gapM: number, extra: object = {}) => ({ id, state, gapM, since: 0, lastSeenAgoMs: 0, s: 0, ...extra }) as never;

test('alerts: routing (self vs lead/sweep), one per change, re-alert on 50 % growth or 5 minutes, "back" is soft', () => {
  const a = createAlertDecider({ selfId: 'me', nameOf: (id) => (id === 'x' ? 'Ali' : 'Me') });
  const e1 = a.decide(0, [st('x', 'behind', 1400), st('me', 'with_pack', 0)]);
  assert.deepEqual(e1.map((e) => [e.target, e.text]), [['leadSweep', 'Ali is 1.4 km behind.']]);
  assert.equal(a.decide(60_000, [st('x', 'behind', 1500)]).length, 0);
  assert.equal(a.decide(120_000, [st('x', 'behind', 2200)]).length, 1); // grew by more than 50 %
  assert.equal(a.decide(180_000, [st('x', 'behind', 2300)]).length, 0);
  assert.equal(a.decide(180_000 + 5 * 60_000, [st('x', 'behind', 2300)]).length, 1); // 5 minutes
  const mine = a.decide(1e7, [st('me', 'behind', 1400)]);
  assert.equal(mine[0]!.target, 'self');
  assert.equal(mine[0]!.text, "You're 1.4 kilometres behind the group.");
  assert.equal(mine[0]!.key, 'ride|me|behind');
  const back = a.decide(1e7 + 1000, [st('me', 'with_pack', 0)]);
  assert.deepEqual(back.map((e) => [e.kind, e.priority]), [['back', 'low']]);
  const ahead = a.decide(2e7, [st('me', 'ahead', 2000)]);
  assert.equal(ahead[0]!.text, "You're 2 kilometres ahead of the group. Ease off or wait at the next stop.");
});

test('alerts: signal lost goes to Lead/Sweep with the age; incidents produce no gap alert', () => {
  const a = createAlertDecider({ selfId: 'me', nameOf: () => 'Ali' });
  const lost = a.decide(0, [st('x', 'signal_lost', 0, { lastSeenAgoMs: 180_000 })]);
  assert.equal(lost[0]!.text, 'Lost signal from Ali. Last seen 3 minutes ago.');
  assert.equal(a.decide(1, [st('y', 'incident', 900)]).length, 0);
});

test('progress: a growing breadcrumb extends in a straight line, so riders behind its start still get a gap', () => {
  const crumb = buildBreadcrumb(Array.from({ length: 20 }, (_, i) => pointAlong(route, 3000 + i * 50)))!;
  const behind = pointAlong(route, 3000 - 1200);
  assert.ok(projectOnRoute(crumb, behind).s < 1, 'clamped without extend');
  const ext = projectOnRoute(crumb, behind, 150, true).s;
  assert.ok(ext < -1100 && ext > -1300, `got ${ext}`);
});
