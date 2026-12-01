/**
 * rideStore unit tests (F2.1 §9).
 * Uses in-memory storage to avoid SQLite; mocks queue so no network/DB needed.
 */
import { useRideStore, setRideStorageForTests } from '../rideStore';
import { createMemoryRideStorage } from '../rideStorage';

// ── Mocks ─────────────────────────────────────────────────────────────────────

jest.mock('@/lib/queueExport', () => ({
  queue: { enqueue: jest.fn(() => 'mock-queue-id') },
  uuidV4: jest.fn(() => 'test-uuid-' + Math.random().toString(36).slice(2, 8)),
}));

const mockParking = jest.fn();
jest.mock('@/features/parking/store', () => ({ autoSaveParking: (...a: unknown[]) => mockParking(...a) }));

jest.mock('../api', () => ({
  ensureActivityQueueHandler: jest.fn(),
  saveActivityRemote: jest.fn(),
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

const makeFix = (overrides: Partial<import('@dom/engine').GpsFix> = {}): import('@dom/engine').GpsFix => ({
  t: Date.now(),
  lat: 33.72148,
  lng: 73.04329,
  alt: 507,
  acc: 10,
  speed: 15,
  heading: -1,
  ...overrides,
});

function resetStore() {
  const mem = createMemoryRideStorage();
  setRideStorageForTests(mem);
  useRideStore.getState().resetForTests();
  return mem;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('rideStore — state machine', () => {
  beforeEach(() => { resetStore(); });
  afterAll(() => { setRideStorageForTests(null); });

  it('starts idle', () => {
    expect(useRideStore.getState().status).toBe('idle');
  });

  it('idle → starting → recording on first pushFix', () => {
    const { startRide, pushFix } = useRideStore.getState();
    expect(startRide({ bikeId: null, mode: 'solo' })).toBe(true);
    expect(useRideStore.getState().status).toBe('starting');
    pushFix(makeFix());
    expect(useRideStore.getState().status).toBe('recording');
  });

  it('recording → paused → recording', () => {
    const store = useRideStore.getState();
    store.startRide({ bikeId: null, mode: 'solo' });
    store.pushFix(makeFix());
    expect(useRideStore.getState().pauseRide()).toBe(true);
    expect(useRideStore.getState().status).toBe('paused');
    expect(useRideStore.getState().resumeRide()).toBe(true);
    expect(useRideStore.getState().status).toBe('recording');
  });

  it('stop from paused works and returns summary', () => {
    const store = useRideStore.getState();
    store.startRide({ bikeId: null, mode: 'solo' });
    store.pushFix(makeFix({ speed: 20 }));
    store.pauseRide();
    const summary = useRideStore.getState().stopRide();
    expect(summary).not.toBeNull();
    expect(summary!.mode).toBe('solo');
    expect(useRideStore.getState().status).toBe('idle');
  });

  it('invalid transitions return false', () => {
    const s = useRideStore.getState();
    // Can't pause when idle
    expect(s.pauseRide()).toBe(false);
    // Can't resume when idle
    expect(s.resumeRide()).toBe(false);
    // Can't start when already starting
    s.startRide({ bikeId: null, mode: 'solo' });
    expect(useRideStore.getState().startRide({ bikeId: null, mode: 'group' })).toBe(false);
  });

  it('pushFix ignored in idle/stopping states', () => {
    const store = useRideStore.getState();
    // idle — should be ignored
    store.pushFix(makeFix());
    expect(useRideStore.getState().stats.pointCount).toBe(0);
    // stopping
    store.startRide({ bikeId: null, mode: 'solo' });
    store.pushFix(makeFix());
    // manually trip to stopping (simulate by calling stopRide)
    useRideStore.getState().stopRide();
    const prevCount = useRideStore.getState().stats.pointCount;
    store.pushFix(makeFix());
    expect(useRideStore.getState().stats.pointCount).toBe(prevCount);
  });

  it('low battery warning toggles', () => {
    const store = useRideStore.getState();
    expect(store.lowBatteryWarning).toBe(false);
    store.setLowBatteryWarning(true);
    expect(useRideStore.getState().lowBatteryWarning).toBe(true);
    store.setLowBatteryWarning(false);
    expect(useRideStore.getState().lowBatteryWarning).toBe(false);
  });
});

describe('rideStore — crash recovery', () => {
  it('checkRecoverableRide returns true when active ride exists in storage', () => {
    const mem = resetStore();
    // Simulate a previous ride saved to storage
    const clientId = 'recover-test-client';
    const rideId = 'recover-test-ride';
    mem.saveActiveRide({
      id: rideId,
      clientId,
      mode: 'solo',
      bikeId: null,
      eventId: null,
      startedAt: new Date(Date.now() - 60_000).toISOString(),
      simulated: false,
      status: 'recording',
    });
    mem.appendPoint(rideId, makeFix());
    mem.appendPoint(rideId, makeFix({ lat: 33.722 }));

    const found = useRideStore.getState().checkRecoverableRide();
    expect(found).toBe(true);
    const rec = useRideStore.getState().recoverableRide;
    expect(rec).not.toBeNull();
    expect(rec!.pointCount).toBe(2);
  });

  it('recoverAndResume replays all stored points and sets status to recording', () => {
    const mem = resetStore();
    const rideId = 'recover-ride-2';
    mem.saveActiveRide({
      id: rideId,
      clientId: 'c2',
      mode: 'solo',
      bikeId: null,
      eventId: null,
      startedAt: new Date(Date.now() - 120_000).toISOString(),
      simulated: false,
      status: 'recording',
    });
    for (let i = 0; i < 5; i++) mem.appendPoint(rideId, makeFix({ lat: 33.72 + i * 0.001, t: Date.now() + i * 1000 }));

    useRideStore.getState().checkRecoverableRide();
    const ok = useRideStore.getState().recoverAndResume();
    expect(ok).toBe(true);
    expect(useRideStore.getState().status).toBe('recording');
    expect(useRideStore.getState().stats.pointCount).toBeGreaterThan(0);
  });

  it('discardRide clears everything', () => {
    const mem = resetStore();
    const rideId = 'discard-test';
    mem.saveActiveRide({
      id: rideId,
      clientId: 'c3',
      mode: 'group',
      bikeId: null,
      eventId: null,
      startedAt: new Date().toISOString(),
      simulated: false,
      status: 'recording',
    });
    mem.appendPoint(rideId, makeFix());
    useRideStore.getState().checkRecoverableRide();
    useRideStore.getState().discardRide();

    const s = useRideStore.getState();
    expect(s.status).toBe('idle');
    expect(s.rideLocalId).toBeNull();
    expect(s.recoverableRide).toBeNull();
    expect(mem.getActiveRide()).toBeNull();
  });

  it('F5.4: ending a ride remembers where it ended ("Last parked")', () => {
    mockParking.mockClear();
    const store = useRideStore.getState();
    store.startRide({ bikeId: null, mode: 'solo' });
    store.pushFix(makeFix({ lat: 33.8, lng: 73.1 }));
    useRideStore.getState().stopRide();
    expect(mockParking).toHaveBeenCalledWith(expect.objectContaining({ lat: 33.8, lng: 73.1 }));
  });

  it('F5.4: a parking failure never stops a ride from saving', () => {
    mockParking.mockImplementationOnce(() => {
      throw new Error('storage broke');
    });
    const store = useRideStore.getState();
    store.startRide({ bikeId: null, mode: 'solo' });
    store.pushFix(makeFix());
    expect(useRideStore.getState().stopRide()).not.toBeNull();
  });
});
