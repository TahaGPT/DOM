import { COUNTDOWN_SECONDS, useIncidentStore, type IncidentContext } from '../incidentStore';
import type { DispatchDeps } from '../dispatch';

const BASE_CTX: IncidentContext = {
  type: 'crash',
  userId: 'u1',
  riderName: 'Ali',
  riderPhone: '+923001112233',
  language: 'en',
  lat: 33.6844,
  lng: 73.0479,
  place: 'Margalla Rd',
};

function makeSuccessDispatchDeps() {
  const calls: Record<string, unknown>[] = [];
  const deps: DispatchDeps = {
    isOnline: async () => true,
    postSosDispatch: async (payload) => {
      calls.push(payload);
      return {
        ok: true,
        liveTrackToken: 'tok_123',
        actions: [
          {
            id: 'a1',
            incidentId: String(payload.incident_id),
            kind: 'sms',
            targetLabel: 'Sara',
            status: 'delivered',
            createdAt: new Date().toISOString(),
          },
        ],
      };
    },
    getCachedContacts: async () => [],
    openNativeSmsComposer: async () => false,
    sleep: async () => {},
    now: () => 1000,
  };
  return { deps, calls };
}

describe('incidentStore (F3.2)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    useIncidentStore.getState().resetForTests();
  });

  afterEach(() => {
    useIncidentStore.getState().resetForTests();
    jest.useRealTimers();
  });

  it('counts down 30 s then dispatches', async () => {
    const { deps, calls } = makeSuccessDispatchDeps();
    const id = useIncidentStore.getState().startCountdown(BASE_CTX, deps);
    expect(id).toBeTruthy();
    expect(useIncidentStore.getState().active?.secondsRemaining).toBe(COUNTDOWN_SECONDS);

    // Advance 29 seconds: still counting down, not dispatched
    jest.advanceTimersByTime(29_000);
    expect(useIncidentStore.getState().active?.secondsRemaining).toBe(1);
    expect(calls).toHaveLength(0);

    // Advance final second -> triggers dispatch
    jest.advanceTimersByTime(1000);
    for (let i = 0; i < 6; i += 1) {
      await Promise.resolve();
    }
    expect(calls).toHaveLength(1);
    expect(useIncidentStore.getState().active?.phase).toBe('dispatched');
  });

  it('cancels before expiry without dispatching', async () => {
    const { deps, calls } = makeSuccessDispatchDeps();
    useIncidentStore.getState().startCountdown(BASE_CTX, deps);
    jest.advanceTimersByTime(5000);
    useIncidentStore.getState().cancelCountdown();
    jest.advanceTimersByTime(30_000);
    await Promise.resolve();
    expect(calls).toHaveLength(0);
    expect(useIncidentStore.getState().active?.phase).toBe('cancelled');
  });

  it('sendNow skips remaining countdown and dispatches immediately', async () => {
    const { deps, calls } = makeSuccessDispatchDeps();
    useIncidentStore.getState().startCountdown(BASE_CTX, deps);
    await useIncidentStore.getState().sendNow(deps);
    expect(calls).toHaveLength(1);
    expect(useIncidentStore.getState().active?.phase).toBe('dispatched');
  });

  it('ignores double TRIGGER while an incident is active', () => {
    const { deps } = makeSuccessDispatchDeps();
    const first = useIncidentStore.getState().startCountdown(BASE_CTX, deps);
    const second = useIncidentStore.getState().startCountdown(BASE_CTX, deps);
    expect(first).toBeTruthy();
    expect(second).toBeNull();
  });
});

