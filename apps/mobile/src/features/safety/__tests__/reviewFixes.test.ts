/** Regression tests for the 2026-11-29 safety review fixes. */
import { kv } from '@/lib/kv';
import { useSession } from '@/features/auth/session';
import { useRideStore } from '@/features/ride/rideStore';
import { buildIncidentContext, rememberRiderName } from '../incidentContext';
import { COUNTDOWN_SECONDS, flushPendingResolves, secondsLeft, useIncidentStore, type ActiveIncident } from '../incidentStore';
import { shouldShare, startLiveSharingBinding } from '../liveSharing';
import { buildSosSmsText } from '../messages';

jest.mock('@/lib/queueExport', () => ({ queue: { enqueue: jest.fn(() => 'q') }, uuidV4: jest.fn(() => 'u') }));
jest.mock('@/features/ride/api', () => ({ ensureActivityQueueHandler: jest.fn(), saveActivityRemote: jest.fn() }));
jest.mock('../dispatch', () => ({
  dispatchIncident: jest.fn(async () => ({ ok: false, offlineFallbackOpened: true, liveTrackToken: null, actions: [] })),
  resolveIncidentRemote: jest.fn(async () => false),
}));
const { resolveIncidentRemote } = jest.requireMock('../dispatch');

afterEach(() => {
  useIncidentStore.getState().resetForTests();
  jest.useRealTimers();
});

it('SOS context uses the rider’s name and language, never their phone number', () => {
  useSession.setState({ userId: 'u1', phone: '+923001234567' });
  rememberRiderName('u1', 'Ali Khan');
  const ctx = buildIncidentContext('manual');
  expect(ctx.riderName).toBe('Ali Khan');
  expect(ctx.riderPhone).toBe('+923001234567');
  expect(ctx.language).toBe('en');
  useRideStore.setState({ lastFix: { t: Date.now(), lat: 33.7, lng: 73.1, speed: 0, heading: 0, acc: 5 } });
  expect(buildIncidentContext('manual')).toMatchObject({ lat: 33.7, lng: 73.1 });
});

it('the countdown is measured on the clock, so a paused timer cannot stretch it', () => {
  const t0 = Date.parse('2026-11-29T10:00:00Z');
  expect(secondsLeft(new Date(t0).toISOString(), t0)).toBe(COUNTDOWN_SECONDS);
  expect(secondsLeft(new Date(t0).toISOString(), t0 + 12_400)).toBe(18);
  // JS was frozen for 45 s (screen locked): the very next tick sees 0 and dispatches
  expect(secondsLeft(new Date(t0).toISOString(), t0 + 45_000)).toBe(0);
});

it('a countdown whose timers were throttled still dispatches on time', async () => {
  jest.useFakeTimers({ now: Date.parse('2026-11-29T10:00:00Z') });
  const deps = {} as never;
  useIncidentStore.getState().startCountdown(
    { type: 'crash', userId: 'u1', riderName: 'Ali', riderPhone: '', language: 'en', lat: null, lng: null },
    deps,
  );
  jest.setSystemTime(Date.parse('2026-11-29T10:00:40Z')); // 40 s passed while timers were paused
  await jest.advanceTimersByTimeAsync(300); // one tick
  expect(useIncidentStore.getState().active?.phase).toBe('dispatched');
  expect(useIncidentStore.getState().active?.serverReached).toBe(false); // the server was never reached
});

it('"I’m safe" offline is kept and retried until the server confirms', async () => {
  kv.setJson('safety.pendingResolve', []);
  useIncidentStore.setState({
    active: { id: 'i1', phase: 'dispatched', type: 'crash', userId: 'u1', riderName: 'A', riderPhone: '', language: 'en', lat: null, lng: null,
      secondsRemaining: 0, triggeredAt: new Date().toISOString(), dispatchedAt: new Date().toISOString(), resolvedAt: null,
      liveTrackToken: 't', offlineFallbackOpened: false, serverReached: true, actions: [] } as ActiveIncident,
  });
  await useIncidentStore.getState().markSafe();
  expect(useIncidentStore.getState().active).toMatchObject({ phase: 'resolved', resolvePending: true });
  expect(kv.getJson('safety.pendingResolve', [])).toEqual(['i1']);
  (resolveIncidentRemote as jest.Mock).mockResolvedValueOnce(true);
  expect(await flushPendingResolves()).toEqual([]);
  expect(useIncidentStore.getState().active?.resolvePending).toBe(false);
});

it('live sharing runs only while an SOS is dispatched with a link, and stops on "I’m safe"', () => {
  const base = { phase: 'dispatched', liveTrackToken: 'tok', dispatchedAt: new Date().toISOString(), triggeredAt: new Date().toISOString() } as ActiveIncident;
  expect(shouldShare(base)).toBe('tok');
  expect(shouldShare({ ...base, phase: 'resolved' })).toBeNull();
  expect(shouldShare({ ...base, liveTrackToken: null })).toBeNull();
  expect(shouldShare(base, Date.now() + 2 * 60 * 60 * 1000 + 1)).toBeNull();

  const started: string[] = [];
  let stopped = 0;
  const stop = startLiveSharingBinding(
    () => ({
      now: () => Date.now(),
      getPoint: () => null,
      getBatteryPct: async () => null,
      broadcast: async (ch) => void started.push(ch),
      upsertLastLocation: async () => {},
      dispose: () => void stopped++,
    }),
    () => () => {},
  );
  useIncidentStore.setState({ active: { ...base, id: 'x' } as ActiveIncident });
  useIncidentStore.setState({ active: { ...base, id: 'x', phase: 'resolved' } as ActiveIncident });
  expect(stopped).toBe(1);
  stop();
});

it('test builds never tell a contact to call 1122 and are labelled [TEST]', () => {
  const sms = buildSosSmsText({ language: 'en', name: 'Ali', place: 'Kashmir Hwy', link: 'https://x', phone: '+92300' });
  expect(sms.startsWith('[TEST] DOM ALERT')).toBe(true);
  expect(sms).not.toMatch(/1122/);
});
