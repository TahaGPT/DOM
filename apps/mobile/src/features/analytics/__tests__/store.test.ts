import { analyseAndKeep, MAX_KEPT, readRideAnalytics, saveRideAnalytics } from '../store';
import type { RideAnalytics } from '../types';

jest.mock('@/lib/kv', () => {
  const m = new Map<string, string>();
  return { kv: { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k), getJson: (k: string, f: unknown) => (m.has(k) ? JSON.parse(m.get(k)!) : f), setJson: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)) } };
});

const a = (km: number): RideAnalytics => ({ v: 1, quality: 'ok', km, hardBrakes: [], hardAccels: [], corners: [], maxLeanL: null, maxLeanR: null, smoothness: { score: 90, brakePenalty: 0, accelPenalty: 0, harshPenalty: 0 } });

describe('analytics kept per ride', () => {
  it('saves and reads back by the ride\'s client id; unknown rides give nothing', () => {
    saveRideAnalytics('ride-1', a(12));
    expect(readRideAnalytics('ride-1')?.km).toBe(12);
    expect(readRideAnalytics('nope')).toBeNull();
  });
  it('keeps only the newest ones', () => {
    for (let i = 0; i < MAX_KEPT + 3; i++) saveRideAnalytics(`bulk-${i}`, a(i));
    expect(readRideAnalytics('bulk-0')).toBeNull();
    expect(readRideAnalytics('bulk-2')).toBeNull();
    expect(readRideAnalytics(`bulk-${MAX_KEPT + 2}`)?.km).toBe(MAX_KEPT + 2);
  });
  it('analysing a ride with too little GPS keeps an "unavailable" note instead of failing', () => {
    const r = analyseAndKeep('short', []);
    expect(r?.quality).toBe('unavailable');
    expect(readRideAnalytics('short')?.quality).toBe('unavailable');
  });
  it('a problem in the analysis returns nothing and never throws (saving a ride must not depend on it)', () => {
    expect(analyseAndKeep('bad', null as never)).toBeNull();
  });
});
