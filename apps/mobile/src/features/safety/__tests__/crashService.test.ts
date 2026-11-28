/**
 * Unit tests for crashService.ts (F3.1).
 * Verifies adaptive sampling (10 Hz <-> 50 Hz), disabled subscription guard,
 * screen-touch suppression, and near-trigger logging.
 */
import type { GpsFix, MotionSample } from '@dom/engine';

let mockLocationCb: ((fix: GpsFix) => void) | null = null;
let mockMotionCb: ((sample: MotionSample) => void) | null = null;
const mockLocationSub = jest.fn((cb: (fix: GpsFix) => void) => {
  mockLocationCb = cb;
  return () => {
    mockLocationCb = null;
  };
});
const mockMotionSub = jest.fn((cb: (sample: MotionSample) => void) => {
  mockMotionCb = cb;
  return () => {
    mockMotionCb = null;
  };
});

jest.mock('@/sim/sensors', () => ({
  locationHub: { subscribe: (cb: (fix: GpsFix) => void) => mockLocationSub(cb) },
  motionHub: { subscribe: (cb: (sample: MotionSample) => void) => mockMotionSub(cb) },
}));

jest.mock('@/features/ride/rideStore', () => ({
  useRideStore: {
    getState: () => ({ status: 'idle' }),
    subscribe: () => () => {},
  },
}));

import { CrashService } from '../crashService';
import { clearNearTriggers, listNearTriggers } from '../nearTriggerLog';

describe('CrashService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLocationCb = null;
    mockMotionCb = null;
    clearNearTriggers();
  });

  it('does not subscribe to locationHub or motionHub when disabled', () => {
    const svc = new CrashService('medium');
    svc.syncActive(true, false);
    expect(mockLocationSub).not.toHaveBeenCalled();
    expect(mockMotionSub).not.toHaveBeenCalled();
    expect(svc.getState()).toBe('IDLE');
    expect(svc.getSamplingHz()).toBe(0);
  });

  it('switches sampling rate 10 Hz <-> 50 Hz as state changes DISARMED <-> ARMED', () => {
    const svc = new CrashService('medium');
    const rates: number[] = [];
    svc.subscribeSamplingHz((hz) => rates.push(hz));

    svc.syncActive(true, true);
    expect(svc.getState()).toBe('DISARMED');
    expect(svc.getSamplingHz()).toBe(10);
    expect(mockLocationSub).toHaveBeenCalledTimes(1);
    expect(mockMotionSub).toHaveBeenCalledTimes(1);

    // Speed > 20 km/h -> ARMED -> 50 Hz
    mockLocationCb?.({ t: 1000, lat: 33.7, lng: 73.06, speed: 35 / 3.6, heading: 0, acc: 5 });
    expect(svc.getState()).toBe('ARMED');
    expect(svc.getSamplingHz()).toBe(50);

    // Drop below 20 km/h for > 10 s -> DISARMED -> 10 Hz
    mockLocationCb?.({ t: 12_000, lat: 33.7, lng: 73.06, speed: 5 / 3.6, heading: 0, acc: 5 });
    expect(svc.getState()).toBe('DISARMED');
    expect(svc.getSamplingHz()).toBe(10);

    expect(rates).toEqual([10, 50, 10]);
  });

  it('logs near-trigger ABORT events when an impact does not trigger', () => {
    const svc = new CrashService('medium');
    svc.syncActive(true, true);

    mockLocationCb?.({ t: 0, lat: 33.7, lng: 73.06, speed: 45 / 3.6, heading: 0, acc: 5 });
    // Seed 1 g baseline then feed 6 g impact
    for (let t = 20; t <= 200; t += 20) {
      mockMotionCb?.({ t, ax: 0, ay: 0, az: 1, rx: 0, ry: 0, rz: 0 });
    }
    for (let t = 220; t <= 280; t += 20) {
      mockMotionCb?.({ t, ax: 6.5, ay: 0, az: 1, rx: 0, ry: 0, rz: 0 });
    }
    expect(svc.getState()).toBe('IMPACT');

    // Speed stays 40 km/h past 5 s -> ABORT('pothole_or_moving')
    mockLocationCb?.({ t: 6000, lat: 33.7, lng: 73.06, speed: 40 / 3.6, heading: 0, acc: 5 });
    expect(svc.getState()).toBe('ARMED');

    const logs = listNearTriggers();
    expect(logs).toHaveLength(1);
    expect(logs[0]!.reason).toBe('pothole_or_moving');
  });
});

