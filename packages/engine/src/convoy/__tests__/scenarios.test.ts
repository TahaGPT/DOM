/** The five convoy situations from the F4.5 spec, played by the F1.7 bots on the Islamabad–Murree route. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BotConvoy } from '../../sim/botConvoy.ts';
import { makeRoute, pointAlong } from '../../route.ts';
import { ROUTES } from '../../sim/routes.ts';
import { buildBreadcrumb, projectOnRoute } from '../progress.ts';
import { createConvoyTracker, type RiderReading } from '../riderState.ts';
import { createAlertDecider, type AlertEvent } from '../alerts.ts';

const route = makeRoute(ROUTES['isb-murree']);

function rig(opts: { observer?: string; useRoute?: boolean } = {}) {
  const bots = new BotConvoy(route, { count: 4, startM: 500 });
  const names = (id: string) => bots.states().find((b) => `b${b.id}` === id)?.name ?? id;
  const tracker = createConvoyTracker({ leadId: () => 'b1' });
  const decider = createAlertDecider({ selfId: opts.observer ?? 'b4', nameOf: names });
  const events: { t: number; e: AlertEvent }[] = [];
  const lastSeen = new Map<string, { t: number; s: number; speed: number }>();
  // the ride starts at the meeting point: the Lead's trail begins where the column began (riders behind the start of
  // the trail would all read as "at the start"; riders ahead of its end as "at the end")
  const trail: { lat: number; lng: number }[] = Array.from({ length: 34 }, (_, i) => pointAlong(route, i * 25));
  let t = 0;
  let last: ReturnType<typeof tracker.update> | null = null;
  const crumbCache: { route: ReturnType<typeof buildBreadcrumb> } = { route: null };
  const second = () => {
    bots.tick(1000);
    t += 1000;
    const states = bots.states();
    const b1 = states[0]!;
    trail.push({ lat: b1.lat, lng: b1.lng });
    if (opts.useRoute === false) crumbCache.route = buildBreadcrumb(trail);
    const track = opts.useRoute === false ? crumbCache.route : route;
    for (const b of bots.broadcasts()) {
      const s = track ? projectOnRoute(track, b).s : null;
      if (s !== null) lastSeen.set(`b${b.id}`, { t, s, speed: b.speed });
    }
    const readings: RiderReading[] = states.map((b) => {
      const seen = lastSeen.get(`b${b.id}`);
      return { id: `b${b.id}`, s: seen?.s ?? null, speed: seen?.speed ?? 0, ageMs: seen ? t - seen.t : 1e9 };
    });
    last = tracker.update(t, readings);
    for (const e of decider.decide(t, last.riders)) events.push({ t, e });
  };
  const run = (seconds: number) => { for (let i = 0; i < seconds; i++) second(); };
  return { bots, run, events, status: (id: string) => last!.riders.find((r) => r.id === id)!, now: () => t };
}

test('falls behind: one alert to Sweep within 25 s of crossing the threshold, then silence', () => {
  const r = rig();
  r.run(60); // riding together
  assert.equal(r.events.length, 0);
  const t0 = r.now();
  r.bots.fallBehind(2, 1300); // 1300 m back: well past the 1 km threshold
  r.run(24);
  assert.equal(r.events.length, 1);
  assert.equal(r.events[0]!.e.target, 'leadSweep');
  assert.match(r.events[0]!.e.text, /^Ali bot is 1\.\d km behind\.$/);
  assert.ok(r.events[0]!.t - t0 <= 25_000);
  r.run(240);
  assert.equal(r.events.length, 1, 'exactly one alert while the gap stays the same');
  r.bots.fallBehind(2, 900); // the gap grows by more than 50 %
  r.run(30);
  assert.equal(r.events.length, 2);
});

test('the rider who falls behind hears it themselves', () => {
  const r = rig({ observer: 'b2' });
  r.run(30);
  r.bots.fallBehind(2, 1300);
  r.run(30);
  assert.equal(r.events[0]!.e.target, 'self');
  assert.match(r.events[0]!.e.text, /^You're 1\.\d kilometres behind the group\.$/);
  r.bots.regroup(2);
  r.run(10);
  assert.equal(r.events.at(-1)!.e.kind, 'back');
});

test('rider ahead: that rider and Lead/Sweep are told', () => {
  const r = rig({ observer: 'b4' });
  r.run(30);
  r.bots.surgeAhead(1, 2000);
  r.run(30);
  assert.equal(r.status('b1').state, 'ahead');
  assert.match(r.events[0]!.e.text, /^Lead bot is 2\.\d km ahead\.$/);
  const self = rig({ observer: 'b1' });
  self.run(30);
  self.bots.surgeAhead(1, 2000);
  self.run(30);
  assert.match(self.events[0]!.e.text, /^You're 2\.\d kilometres ahead of the group\. Ease off or wait at the next stop\.$/);
});

test('signal lost: no "behind" alert, signal_lost after 60 s, and it recovers', () => {
  const r = rig();
  r.run(30);
  r.bots.goSilent(3);
  r.run(59);
  assert.notEqual(r.status('b3').state, 'signal_lost');
  r.run(5);
  assert.equal(r.status('b3').state, 'signal_lost');
  r.run(300);
  assert.ok(r.events.every((x) => x.e.kind !== 'behind'));
  assert.equal(r.events.filter((x) => x.e.kind === 'signal_lost').length, 1);
  r.bots.resume(3);
  r.run(5);
  assert.equal(r.status('b3').state, 'with_pack');
});

test('no planned route: the leader’s breadcrumb gives the same states and a gap within 10 %', () => {
  const withRoute = rig();
  const crumb = rig({ useRoute: false });
  for (const r of [withRoute, crumb]) {
    r.run(60);
    r.bots.fallBehind(2, 1500);
    r.run(40);
  }
  assert.equal(crumb.status('b2').state, 'behind');
  const a = withRoute.status('b2').gapM;
  const b = crumb.status('b2').gapM;
  assert.ok(Math.abs(a - b) / a < 0.1, `${a} vs ${b}`);
  assert.equal(crumb.events.length, withRoute.events.length);
});

test('a rider who crashes and stays is reported as incident only when the SOS flow says so, otherwise as stopped off-pack', () => {
  const r = rig();
  r.run(30);
  r.bots.crash(3);
  r.run(200);
  assert.equal(r.status('b3').state, 'stopped_offpack');
});
