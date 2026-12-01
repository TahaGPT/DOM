import { createEngineLoop } from '@/features/convoy/engineLoop';
import { initialConvoyState, useConvoy, type PingKind } from '@/features/convoy/convoyStore';
import type { QuickMsg } from '@/features/convoy/quickMessages/phrases';
import { routeFromPolyline } from '@/features/convoy/engineBridge';
import { applyDevCommand } from '../commands';
import { botPings, botSays, currentSimMyFix, currentSimRoster, currentSimRoute, enableSimConvoy, SIM_EVENT_ID, simRoster, syncSimConvoy, useSimLog, wrapController } from '../convoyBridge';
import { getSim } from '../simStore';

jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));

const ME = 'me-user';
const real = {
  sendQuick: jest.fn((m: QuickMsg) => (void m, false)),
  sendPing: jest.fn((k: PingKind) => (void k, false)),
  stopSharing: jest.fn(async (r?: 'user' | 'signed_out') => void r),
};
const controller = wrapController(real);

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(2_000_000);
  useConvoy.setState(initialConvoyState);
  useSimLog.setState({ lines: [] });
  enableSimConvoy();
  jest.clearAllMocks();
});
afterEach(() => {
  applyDevCommand({ type: 'reset' });
  jest.useRealTimers();
});

const sync = () => syncSimConvoy(getSim().bots, ME, Date.now());
const run = (seconds: number) => {
  for (let i = 0; i < seconds; i++) {
    jest.advanceTimersByTime(1000);
    sync();
  }
};

it('the bots become the live group: sharers, positions, roles; stopping the bots clears it', () => {
  applyDevCommand({ type: 'bots', n: 4, route: 'isb-murree' });
  run(2);
  const s = useConvoy.getState();
  expect(s).toMatchObject({ status: 'on', eventId: SIM_EVENT_ID, eventTitle: 'Simulated ride' });
  expect(s.sharers).toEqual([ME, 'sim:1', 'sim:2', 'sim:3', 'sim:4']);
  expect(Object.keys(s.riders)).toEqual(['sim:1', 'sim:2', 'sim:3', 'sim:4']);
  const roster = currentSimRoster(ME);
  expect(roster.riders.find((r) => r.id === 'sim:1')!.role).toBe('lead');
  expect(roster.riders.find((r) => r.id === 'sim:4')!.role).toBe('sweep');
  expect(roster.hostId).toBe('sim:1');
  applyDevCommand({ type: 'bots', n: 0, route: 'isb-murree' });
  sync();
  expect(useConvoy.getState().eventId).toBeNull();
});

it('a silent bot’s last position freezes and ages instead of vanishing', () => {
  applyDevCommand({ type: 'bots', n: 3, route: 'isb-murree' });
  run(3);
  const before = useConvoy.getState().riders['sim:2']!;
  applyDevCommand({ type: 'bot', id: 2, action: 'go-silent', metres: 0 });
  run(30);
  const after = useConvoy.getState().riders['sim:2']!;
  expect(after.lat).toBe(before.lat);
  expect(Date.now() - after.receivedAt).toBeGreaterThanOrEqual(29_000);
  expect(useConvoy.getState().riders['sim:1']!.receivedAt).toBe(Date.now());
});

it('never touches a real convoy session', () => {
  useConvoy.setState({ status: 'on', eventId: 'a1111111-1111-4111-8111-111111111111', sharers: ['x'] });
  applyDevCommand({ type: 'bots', n: 2, route: 'isb-murree' });
  run(2);
  expect(useConvoy.getState().eventId).toBe('a1111111-1111-4111-8111-111111111111');
  expect(useConvoy.getState().sharers).toEqual(['x']);
});

it('“ride as bot N” makes this phone that bot: it is not in the others’ positions, and its fix comes from the bot', () => {
  applyDevCommand({ type: 'bots', n: 4, route: 'isb-murree', me: 4 });
  run(2);
  expect(getSim().bots.me).toBe(4);
  expect(Object.keys(useConvoy.getState().riders)).toEqual(['sim:1', 'sim:2', 'sim:3']);
  expect(useConvoy.getState().sharers).toEqual([ME, 'sim:1', 'sim:2', 'sim:3']);
  expect(simRoster(getSim().bots, ME).riders.find((r) => r.id === ME)).toMatchObject({ name: 'You', role: 'sweep' });
  const fix = currentSimMyFix()!;
  const bot4 = getSim().bots.states.find((b) => b.id === 4)!;
  expect(fix).toMatchObject({ lat: bot4.lat, lng: bot4.lng });
  applyDevCommand({ type: 'bots-me', me: null });
  expect(currentSimMyFix()).toBeNull();
  applyDevCommand({ type: 'bots-me', me: 9 }); // no such bot: ignored
  expect(getSim().bots.me).toBeNull();
});

it('bots can send quick messages and pings that arrive like real ones; only while a simulated ride is on', () => {
  expect(botSays(2, 'fuel_stop', 'all')).toBe(false);
  applyDevCommand({ type: 'bots', n: 3, route: 'isb-murree', me: 3 });
  run(1);
  applyDevCommand({ type: 'bot-say', id: 2, phrase: 'police_check', to: 'lead' });
  expect(useConvoy.getState().quick).toMatchObject({ msg: { uid: 'sim:2', phrase: 'police_check', to: 'lead' }, seq: 1 });
  applyDevCommand({ type: 'bot-ping', id: 1, kind: 'regroup' });
  expect(useConvoy.getState().ping).toMatchObject({ kind: 'regroup', fromId: 'sim:1' });
  expect(botSays(3, 'fuel_stop', 'all')).toBe(false); // bot 3 is this phone
  expect(botPings(9, 'regroup')).toBe(false);
});

it('what this phone sends goes to the bots and is logged; outside a simulated ride the real controller is used', () => {
  expect(controller.sendQuick({ uid: ME, id: 'q', to: 'all', phrase: 'fuel_stop', text: null, sentAt: 1 })).toBe(false);
  expect(real.sendQuick).toHaveBeenCalledTimes(1);
  applyDevCommand({ type: 'bots', n: 3, route: 'isb-murree' });
  run(1);
  expect(controller.sendQuick({ uid: ME, id: 'q', to: 'all', phrase: 'fuel_stop', text: null, sentAt: 1 })).toBe(true);
  expect(controller.sendQuick({ uid: ME, id: 'q2', to: 'lead', phrase: 'slow_down', text: null, sentAt: 1 })).toBe(true);
  expect(controller.sendQuick({ uid: ME, id: 'q2', to: 'lead', phrase: null, text: null, sentAt: 1, retract: true })).toBe(true);
  expect(controller.sendPing('regroup')).toBe(true);
  expect(useSimLog.getState().lines).toEqual(['Bots received: regroup', 'Bots: message taken back', 'Bots received “slow down” for the Lead', 'Bots received “fuel stop” (3 bots)']);
  expect(real.sendQuick).toHaveBeenCalledTimes(1);
});

it('“Stop sharing” is respected until the bots are started again', async () => {
  applyDevCommand({ type: 'bots', n: 2, route: 'isb-murree' });
  run(1);
  await controller.stopSharing();
  expect(useConvoy.getState().status).toBe('off');
  run(3);
  expect(useConvoy.getState().status).toBe('off');
  applyDevCommand({ type: 'bots', n: 2, route: 'isb-murree' });
  run(1);
  expect(useConvoy.getState().status).toBe('on');
});

/** The same loop the RideMode hook runs, fed from the bridge: the alerts a tester would hear on the phone. */
function engine(alerts: string[]) {
  const loop = createEngineLoop({
    myId: ME,
    eventId: SIM_EVENT_ID,
    planned: routeFromPolyline(null) ?? currentSimRoute(),
    roster: () => currentSimRoster(ME),
    sharers: () => useConvoy.getState().sharers,
    riders: () => useConvoy.getState().riders,
    myFix: () => currentSimMyFix() ?? { t: Date.now(), lat: 0, lng: 0, speed: 0 },
    incidents: () => new Set(),
    onAlerts: (events) => events.forEach((e) => alerts.push(`${e.target}:${e.text}`)),
    onViewModel: () => {},
    fanout: () => {},
  });
  return (seconds: number) => {
    for (let i = 0; i < seconds; i++) {
      jest.advanceTimersByTime(1000);
      sync();
      if (i % 3 === 2) loop.tick(Date.now());
    }
  };
}

it('end to end: a bot falls behind and the Sweep phone hears it once; a silent bot is “signal lost”, never “behind”', () => {
  const alerts: string[] = [];
  applyDevCommand({ type: 'bots', n: 4, route: 'isb-murree', me: 4 });
  const go = engine(alerts);
  go(60);
  expect(alerts).toEqual([]);
  applyDevCommand({ type: 'bot', id: 2, action: 'fall-behind', metres: 1500 });
  go(60);
  expect(alerts.filter((a) => /Ali bot is 1\.\d km behind/.test(a))).toHaveLength(1);
  applyDevCommand({ type: 'bot', id: 3, action: 'go-silent', metres: 0 });
  go(120);
  expect(alerts.some((a) => /Lost signal from Sara bot/.test(a))).toBe(true);
  expect(alerts.some((a) => /Sara bot is .* behind/.test(a))).toBe(false);
});

it('end to end: riding as the bot that falls behind, this phone hears “You’re … behind the group”', () => {
  const alerts: string[] = [];
  applyDevCommand({ type: 'bots', n: 4, route: 'isb-murree', me: 2 });
  const go = engine(alerts);
  go(45);
  applyDevCommand({ type: 'bot', id: 2, action: 'fall-behind', metres: 1500 });
  go(60);
  expect(alerts[0]).toMatch(/^self:You're 1\.\d kilometres behind the group\.$/);
});

it('riding as a bot makes it the phone’s GPS: the hub follows the bot (speed drops to 0 when it crashes), and real GPS returns after', () => {
  const { locationHub } = require('../sensors') as typeof import('../sensors');
  const seen: { speed: number; lat: number }[] = [];
  const unsub = locationHub.subscribe((f) => seen.push({ speed: f.speed, lat: f.lat }));
  applyDevCommand({ type: 'bots', n: 3, route: 'isb-murree', me: 3 });
  expect(getSim().location.mode).toBe('bot');
  run(2);
  const bot = getSim().bots.states.find((b) => b.id === 3)!;
  expect(seen.at(-1)).toMatchObject({ lat: bot.lat });
  expect(seen.at(-1)!.speed).toBeGreaterThan(10);
  applyDevCommand({ type: 'bot', id: 3, action: 'crash', metres: 0 });
  run(2);
  expect(seen.at(-1)!.speed).toBe(0);
  applyDevCommand({ type: 'bots-me', me: null });
  expect(getSim().location.mode).toBe('real');
  unsub();
});
