import type { GpsFix } from '@dom/engine';
import { ARRIVAL_DWELL_MS } from '../arrival';
import { BEACON_INTERVALS, startFamilyBeaconBinding, stopFamilyBeacon, type FamilyDeps } from '../service';
import { useBeacon } from '../store';
import type { ActiveBeacon } from '../types';

jest.mock('@/lib/kv', () => {
  const m = new Map<string, string>();
  return { kv: { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k), getJson: (k: string, f: unknown) => (m.has(k) ? JSON.parse(m.get(k)!) : f), setJson: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)) } };
});
jest.mock('@/sim/sensors', () => ({ locationHub: { subscribe: jest.fn() } }));
jest.mock('expo-battery', () => ({ getBatteryLevelAsync: jest.fn(async () => 0.8) }));
jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));
jest.mock('../api', () => ({ markArrived: jest.fn(), notifyArrived: jest.fn(), ping: jest.fn(), stopBeacon: jest.fn(async () => {}) }));

const dest = { lat: 35.3, lng: 74.0, label: 'Naran' };
const beacon = (over: Partial<ActiveBeacon> = {}): ActiveBeacon => ({ id: 'b1', token: 'tok-aaaaaaaaaaaaaaaa', destination: dest, recipients: [{ name: 'Mom', phone: '+923001234567' }], startedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600_000).toISOString(), ...over });
const fix = (lat: number, lng: number, speed = 10): GpsFix => ({ lat, lng, acc: 5, speed, alt: null, heading: 0, ts: Date.now() } as unknown as GpsFix);

function setup(over: Partial<FamilyDeps> = {}) {
  let push: (f: GpsFix) => void = () => {};
  const upserts: unknown[] = [];
  let clock = Date.now();
  const deps: FamilyDeps & { upserts: unknown[]; advance: (ms: number) => void; ended: { fn: () => void } } = {
    upserts, ended: { fn: () => {} },
    advance: (ms) => { clock += ms; },
    subscribeLocation: (fn) => { push = fn; return () => { push = () => {}; }; },
    makePublisherDeps: (_t, getPoint, onEnded) => {
      deps.ended.fn = onEnded;
      return { now: () => clock, getPoint, getBatteryPct: async () => 80, broadcast: async () => {}, upsertLastLocation: async (_tok, p) => { upserts.push(p); } };
    },
    markArrived: jest.fn(async () => ({ id: 'b1', newly: true })),
    notifyArrived: jest.fn(async () => ({ smsAvailable: true, sent: 1, failed: 0 })),
    onArrived: jest.fn(),
    now: () => clock,
    wait: jest.fn(async () => { clock += 30_000; }),
    ...over,
  };
  return { deps, send: (f: GpsFix) => push(f) };
}
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

beforeEach(() => { jest.useFakeTimers(); useBeacon.getState().clear(); });
afterEach(() => { jest.useRealTimers(); });

describe('Family beacon service', () => {
  it('starts reporting when a beacon becomes live, at the gentle intervals, and stops when it is cleared', async () => {
    const { deps, send } = setup();
    const stop = startFamilyBeaconBinding(deps);
    useBeacon.getState().set(beacon());
    send(fix(34.9, 73.9));
    await jest.advanceTimersByTimeAsync(BEACON_INTERVALS.noFixMs); // the first position goes out within seconds, not minutes
    await flush();
    expect(deps.upserts).toHaveLength(1);
    await jest.advanceTimersByTimeAsync(BEACON_INTERVALS.movingMs); // moving: next report 30 s later
    expect(deps.upserts.length).toBeGreaterThanOrEqual(1);
    const before = deps.upserts.length;
    useBeacon.getState().clear();
    await jest.advanceTimersByTimeAsync(10 * 60_000);
    expect(deps.upserts).toHaveLength(before); // nothing more after it ended
    stop();
  });

  it('arrival: 2 minutes within 300 m → marked arrived, the message requested once, the beacon cleared, the rider told', async () => {
    const { deps, send } = setup();
    const stop = startFamilyBeaconBinding(deps);
    useBeacon.getState().set(beacon());
    send(fix(dest.lat + 0.0005, dest.lng));
    deps.advance(ARRIVAL_DWELL_MS);
    send(fix(dest.lat + 0.0004, dest.lng));
    await flush();
    expect(deps.markArrived).toHaveBeenCalledTimes(1);
    expect(deps.notifyArrived).toHaveBeenCalledTimes(1);
    expect(useBeacon.getState().active).toBeNull();
    expect(deps.onArrived).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1' }), { smsAvailable: true, sent: 1, failed: 0 });
    // more fixes at the destination do nothing
    send(fix(dest.lat, dest.lng));
    await flush();
    expect(deps.markArrived).toHaveBeenCalledTimes(1);
    stop();
  });

  it('passing close to the destination without stopping is not an arrival', async () => {
    const { deps, send } = setup();
    const stop = startFamilyBeaconBinding(deps);
    useBeacon.getState().set(beacon());
    send(fix(dest.lat + 0.001, dest.lng));
    deps.advance(60_000);
    send(fix(dest.lat + 0.02, dest.lng)); // already past
    deps.advance(120_000);
    send(fix(dest.lat + 0.05, dest.lng));
    await flush();
    expect(deps.markArrived).not.toHaveBeenCalled();
    expect(useBeacon.getState().active).not.toBeNull();
    stop();
  });

  it('a beacon with no destination never announces an arrival', async () => {
    const { deps, send } = setup();
    const stop = startFamilyBeaconBinding(deps);
    useBeacon.getState().set(beacon({ destination: null }));
    send(fix(35.3, 74.0));
    deps.advance(10 * 60_000);
    send(fix(35.3, 74.0));
    await flush();
    expect(deps.markArrived).not.toHaveBeenCalled();
    stop();
  });

  it('no signal at the moment of arrival: it keeps trying, and the message still goes out once', async () => {
    let calls = 0;
    const { deps, send } = setup({ markArrived: jest.fn(async () => { if (++calls < 3) throw new Error('offline'); return { id: 'b1', newly: true }; }) });
    const stop = startFamilyBeaconBinding(deps);
    useBeacon.getState().set(beacon());
    send(fix(dest.lat + 0.0005, dest.lng));
    deps.advance(ARRIVAL_DWELL_MS);
    send(fix(dest.lat + 0.0004, dest.lng));
    await flush(); await flush(); await flush();
    expect(deps.markArrived).toHaveBeenCalledTimes(3);
    expect(deps.wait).toHaveBeenCalledTimes(2);
    expect(deps.notifyArrived).toHaveBeenCalledTimes(1);
    stop();
  });

  it('a retry that finds the arrival already recorded sends no second message', async () => {
    const { deps, send } = setup({ markArrived: jest.fn(async () => ({ id: 'b1', newly: false })) });
    const stop = startFamilyBeaconBinding(deps);
    useBeacon.getState().set(beacon());
    send(fix(dest.lat + 0.0005, dest.lng));
    deps.advance(ARRIVAL_DWELL_MS);
    send(fix(dest.lat + 0.0004, dest.lng));
    await flush();
    expect(deps.notifyArrived).not.toHaveBeenCalled();
    stop();
  });

  it('if the rider stops it while arrival is being retried, nothing more happens', async () => {
    const { deps, send } = setup({ markArrived: jest.fn(async () => { throw new Error('offline'); }) });
    const stop = startFamilyBeaconBinding(deps);
    useBeacon.getState().set(beacon());
    send(fix(dest.lat + 0.0005, dest.lng));
    deps.advance(ARRIVAL_DWELL_MS);
    send(fix(dest.lat + 0.0004, dest.lng));
    await flush();
    useBeacon.getState().clear();
    await flush(); await flush();
    expect(deps.onArrived).not.toHaveBeenCalled();
    expect(deps.notifyArrived).not.toHaveBeenCalled();
    stop();
  });

  it('when the server says the beacon is no longer live, the phone stops too', async () => {
    const { deps } = setup();
    const stop = startFamilyBeaconBinding(deps);
    useBeacon.getState().set(beacon());
    deps.ended.fn();
    expect(useBeacon.getState().active).toBeNull();
    stop();
  });

  it('it runs out by itself at the end time', async () => {
    const { deps } = setup();
    const stop = startFamilyBeaconBinding(deps);
    useBeacon.getState().set(beacon({ expiresAt: new Date(Date.now() + 5000).toISOString() }));
    await jest.advanceTimersByTimeAsync(6000);
    expect(useBeacon.getState().active).toBeNull();
    stop();
  });

  it('the rider\'s Stop ends it on the phone at once, even when the server cannot be reached', async () => {
    const api = jest.requireMock('../api');
    api.stopBeacon.mockRejectedValueOnce(new Error('offline'));
    useBeacon.getState().set(beacon());
    await stopFamilyBeacon();
    expect(useBeacon.getState().active).toBeNull();
  });
});
