import { readRideAnalytics } from '../store';
import { createMemoryRideStorage } from '@/features/ride/rideStorage';
import { setRideStorageForTests, useRideStore } from '@/features/ride/rideStore';
import type { GpsFix } from '@dom/engine';

jest.mock('@/lib/kv', () => {
  const m = new Map<string, string>();
  return { kv: { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k), getJson: (k: string, f: unknown) => (m.has(k) ? JSON.parse(m.get(k)!) : f), setJson: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)) } };
});
jest.mock('@/lib/queueExport', () => ({ queue: { enqueue: jest.fn(() => 'q1') }, uuidV4: jest.fn(() => 'id-' + Math.random().toString(36).slice(2, 8)) }));
jest.mock('@/features/parking/store', () => ({ autoSaveParking: jest.fn() }));
jest.mock('@/features/ride/api', () => ({ ensureActivityQueueHandler: jest.fn(), saveActivityRemote: jest.fn() }));

describe('saving a ride keeps its analytics (the points are deleted right after)', () => {
  it('a recorded ride gets its analytics stored under its client id, and the ride still saves', () => {
    const mem = createMemoryRideStorage();
    setRideStorageForTests(mem);
    useRideStore.getState().resetForTests();
    useRideStore.getState().startRide({ bikeId: null, mode: 'solo' });
    // 90 s of steady riding north at 15 m/s
    for (let s = 0; s < 90; s++) useRideStore.getState().pushFix({ t: 1_000_000 + s * 1000, lat: 33.7 + (s * 15) / 111_320, lng: 73, alt: 500, acc: 5, speed: 15, heading: 0 } as GpsFix);
    const summary = useRideStore.getState().stopRide();
    expect(summary).not.toBeNull();
    const a = readRideAnalytics(summary!.clientId);
    expect(a).not.toBeNull();
    expect(a!.v).toBe(1);
    expect(mem.listCompletedActivities()).toHaveLength(1);
  });
});
