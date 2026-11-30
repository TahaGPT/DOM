import { BotConvoy, ROUTES } from '@dom/engine';
import { makeRoute } from '@dom/engine/route';
import { encodePolyline6 } from '@/features/events/routing';
import { routeFromPolyline, isFanoutDevice, shouldSpeak, toViewModel, type Roster } from '../engineBridge';
import { createEngineLoop } from '../engineLoop';
import { alertText } from '../alertDelivery';
import type { RiderMap } from '../subscriber';

jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));

const roster: Roster = {
  hostId: 'b1',
  riders: [
    { id: 'b1', name: 'Hamza', role: 'lead' },
    { id: 'b2', name: 'Ali', role: 'rider' },
    { id: 'b3', name: 'Sara', role: 'rider' },
    { id: 'b4', name: 'Bilal', role: 'sweep' },
  ],
};
const route = makeRoute(ROUTES['isb-murree']);

function rig(myId: string, opts: { withRoute?: boolean } = {}) {
  const bots = new BotConvoy(route, { count: 4, startM: 500 });
  const riders: RiderMap = {};
  const alerts: string[] = [];
  const pushed: string[] = [];
  let vm: ReturnType<typeof toViewModel> | null = null;
  const sharers = ['b1', 'b2', 'b3', 'b4'];
  let now = 1_000_000;
  const sentAt = new Map<string, number>();
  const loop = createEngineLoop({
    myId,
    eventId: 'e1',
    planned: opts.withRoute === false ? null : routeFromPolyline(encodePolyline6(route.points)),
    roster: () => roster,
    sharers: () => sharers,
    riders: () => riders,
    myFix: () => {
      const b = bots.states().find((s) => `b${s.id}` === myId)!;
      return { t: now, lat: b.lat, lng: b.lng, speed: b.speed };
    },
    incidents: () => new Set(),
    onAlerts: (events) => events.forEach((e) => alerts.push(`${e.target}:${e.text}`)),
    onViewModel: (v) => (vm = v),
    fanout: (e) => pushed.push(e.key),
  });
  const run = (seconds: number) => {
    for (let i = 0; i < seconds; i++) {
      bots.tick(1000);
      now += 1000;
      for (const b of bots.broadcasts()) {
        sentAt.set(`b${b.id}`, now);
        riders[`b${b.id}`] = { uid: `b${b.id}`, sentAt: now, fixAgeMs: 0, lat: b.lat, lng: b.lng, speed: b.speed, heading: 0, acc: 5, battery: 80, receivedAt: now };
      }
      if (i % 3 === 2) loop.tick(now);
    }
  };
  return { bots, run, alerts, pushed, vm: () => vm };
}

it('Sweep’s phone: one alert for a straggler, the convoy bar marks them, and nothing is pushed by the Sweep', () => {
  const r = rig('b4');
  r.run(60);
  expect(r.alerts).toEqual([]);
  r.bots.fallBehind(2, 1300);
  r.run(45);
  expect(r.alerts).toHaveLength(1);
  expect(r.alerts[0]).toMatch(/^leadSweep:Ali is 1\.\d km behind\.$/);
  const ali = (r.vm() as { riders: { id: string; state: string }[] }).riders.find((x) => x.id === 'b2')!;
  expect(ali.state).toBe('behind');
  expect(r.pushed).toEqual([]); // the Lead's phone is the one that sends pushes
});

it('Lead’s phone: the same straggler is pushed exactly once', () => {
  const r = rig('b1');
  r.run(60);
  r.bots.fallBehind(2, 1300);
  r.run(200);
  expect(r.pushed).toEqual(['e1|b2|behind']);
});

it('the straggler hears it about themselves; a silent rider is "signal lost", never "behind"', () => {
  const mine = rig('b2');
  mine.run(30);
  mine.bots.fallBehind(2, 1300);
  mine.run(40);
  expect(mine.alerts[0]).toMatch(/^self:You're 1\.\d kilometres behind the group\.$/);
  const lost = rig('b4');
  lost.run(30);
  lost.bots.goSilent(3);
  lost.run(120);
  expect(lost.alerts.some((a) => /behind/.test(a))).toBe(false);
  expect(lost.alerts.filter((a) => /Lost signal from Sara/.test(a))).toHaveLength(1);
});

it('works without a planned route (Lead’s trail)', () => {
  const r = rig('b4', { withRoute: false });
  r.run(60);
  r.bots.fallBehind(2, 1500);
  r.run(60);
  expect(r.alerts.some((a) => /Ali is 1\.\d km behind/.test(a))).toBe(true);
});

it('who speaks follows the “Group alerts” setting; one phone sends pushes', () => {
  const lead = { id: 'b1', role: 'lead' as const, isHost: true };
  const rider = { id: 'b2', role: 'rider' as const, isHost: false };
  const aboutOther = { target: 'leadSweep' as const, riderId: 'b3' };
  expect(shouldSpeak(aboutOther, lead, 'leadSweep')).toBe(true);
  expect(shouldSpeak(aboutOther, rider, 'leadSweep')).toBe(false);
  expect(shouldSpeak(aboutOther, rider, 'everyone')).toBe(true);
  expect(shouldSpeak(aboutOther, lead, 'me')).toBe(false);
  expect(shouldSpeak({ target: 'self', riderId: 'b2' }, rider, 'me')).toBe(true);
  expect(isFanoutDevice(roster, ['b1', 'b4'], 'b1')).toBe(true);
  expect(isFanoutDevice(roster, ['b1', 'b4'], 'b4')).toBe(false);
  expect(isFanoutDevice(roster, ['b4', 'b2'], 'b4')).toBe(true); // the host (b1 is host AND lead) is not sharing → Sweep
});

it('words are translated with the distance in the rider’s language', () => {
  const t = (k: string, o?: Record<string, unknown>) => (k === 'convoy.dist.km' ? `${o!.n} KM` : k === 'convoy.alert.behind.self' ? `behind ${o!.distance}` : k);
  const e = { key: 'k', riderId: 'b2', kind: 'behind', target: 'self', priority: 'high', textKey: 'convoy.alert.behind.self', params: { gapM: 1400, distance: 'x' }, text: 'English' } as never;
  expect(alertText(e, t)).toBe('behind 1.4 KM');
  expect(alertText({ ...(e as object), textKey: 'missing.key' } as never, t)).toBe('English');
});
