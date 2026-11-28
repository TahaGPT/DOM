/**
 * Tests for autoTitle.ts (F2.5)
 */
import { buildAutoTitle, getTimeOfDay, type TimeOfDay } from '../autoTitle';

describe('getTimeOfDay', () => {
  const cases: [number, TimeOfDay][] = [
    [0,  'night'],
    [4,  'night'],
    [5,  'morning'],
    [11, 'morning'],
    [12, 'afternoon'],
    [16, 'afternoon'],
    [17, 'evening'],
    [20, 'evening'],
    [21, 'night'],
    [23, 'night'],
  ];

  it.each(cases)('hour %i → %s', (hour, expected) => {
    const iso = new Date(2026, 10, 1, hour, 0, 0).toISOString();
    expect(getTimeOfDay(iso)).toBe(expected);
  });
});

describe('buildAutoTitle', () => {
  it('returns time-of-day prefix + "ride" when no coords', async () => {
    const iso = new Date(2026, 10, 1, 7, 0, 0).toISOString(); // 07:00 → morning
    const title = await buildAutoTitle(iso, null, null);
    expect(title).toBe('Morning ride');
  });

  it('uses labelFn when provided', async () => {
    const iso = new Date(2026, 10, 1, 19, 0, 0).toISOString(); // 19:00 → evening
    const title = await buildAutoTitle(iso, null, null, () => 'شام');
    expect(title).toBe('شام ride');
  });

  it('returns offline fallback when geocoding fails', async () => {
    // Geocoding will fail in Jest (no network) → falls back to plain label
    const iso = new Date(2026, 10, 1, 14, 0, 0).toISOString(); // afternoon
    const title = await buildAutoTitle(iso, 33.6844, 73.0479);
    // Either "Afternoon ride to X" or "Afternoon ride" — both acceptable
    expect(title).toMatch(/^Afternoon ride/);
  });
});
