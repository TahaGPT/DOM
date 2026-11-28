import {
  intervalForSpeed,
  MOVING_INTERVAL_MS,
  startLivePublisher,
  STATIONARY_INTERVAL_MS,
  type LivePayload,
  type LivePublisherDeps,
} from '../livePublisher';

describe('livePublisher (F3.5)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('uses 10 s interval when moving and 30 s when stationary, and stops cleanly', async () => {
    expect(intervalForSpeed(25)).toBe(MOVING_INTERVAL_MS);
    expect(intervalForSpeed(0)).toBe(STATIONARY_INTERVAL_MS);

    let clock = 100_000;
    const broadcasts: LivePayload[] = [];
    const upserts: LivePayload[] = [];

    const deps: LivePublisherDeps = {
      now: () => clock,
      getPoint: () => ({ lat: 33.6844, lng: 73.0479, acc: 8, speedKmh: 25 }),
      getBatteryPct: async () => 41,
      broadcast: async (_ch, p) => {
        broadcasts.push(p);
      },
      upsertLastLocation: async (_tok, p) => {
        upserts.push(p);
      },
    };

    const flush = async () => {
      for (let i = 0; i < 6; i += 1) await Promise.resolve();
    };

    const pub = startLivePublisher('tok_123', deps);
    await flush();
    expect(broadcasts).toHaveLength(1);
    expect(upserts).toHaveLength(1);

    clock += MOVING_INTERVAL_MS;
    jest.advanceTimersByTime(MOVING_INTERVAL_MS);
    await flush();
    expect(broadcasts).toHaveLength(2);
    expect(upserts).toHaveLength(1); // < 60 s since last upsert

    pub.stop();
    clock += MOVING_INTERVAL_MS;
    jest.advanceTimersByTime(MOVING_INTERVAL_MS);
    await flush();
    expect(broadcasts).toHaveLength(2);
  });
});

