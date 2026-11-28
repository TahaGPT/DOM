/**
 * Tests for totals.ts (F2.5)
 */
import { groupByMonth, sumTotals, formatDuration } from '../totals';
import type { LocalActivitySummary } from '@/features/ride/rideStorage';

function makeRide(overrides: Partial<LocalActivitySummary> = {}): LocalActivitySummary {
  return {
    clientId: Math.random().toString(36).slice(2),
    bikeId: null,
    eventId: null,
    mode: 'solo',
    startedAt: new Date().toISOString(),
    endedAt: new Date().toISOString(),
    distanceM: 10_000,
    movingS: 1_800,
    avgKmh: 20,
    maxKmh: 60,
    elevGainM: 50,
    polyline: '',
    simulated: false,
    queueItemId: null,
    ...overrides,
  };
}

describe('groupByMonth', () => {
  it('returns empty array for empty input', () => {
    expect(groupByMonth([])).toHaveLength(0);
  });

  it('groups rides from the same month into one MonthGroup', () => {
    const rides = [
      makeRide({ startedAt: '2026-11-01T10:00:00+05:00' }),
      makeRide({ startedAt: '2026-11-15T14:00:00+05:00' }),
      makeRide({ startedAt: '2026-11-28T18:00:00+05:00' }),
    ];
    const groups = groupByMonth(rides);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.label).toContain('November');
    expect(groups[0]!.totals.rideCount).toBe(3);
  });

  it('separates rides from different months', () => {
    const rides = [
      makeRide({ startedAt: '2026-10-10T10:00:00+05:00' }),
      makeRide({ startedAt: '2026-11-10T10:00:00+05:00' }),
    ];
    const groups = groupByMonth(rides);
    expect(groups).toHaveLength(2);
  });

  it('month totals equal sum of all contained rides', () => {
    const rides = [
      makeRide({ startedAt: '2026-11-01T10:00:00+05:00', distanceM: 5_000, movingS: 900 }),
      makeRide({ startedAt: '2026-11-02T10:00:00+05:00', distanceM: 7_000, movingS: 1200 }),
    ];
    const groups = groupByMonth(rides);
    const totals = groups[0]!.totals;
    expect(totals.distanceM).toBe(12_000);
    expect(totals.movingS).toBe(2_100);
    expect(totals.rideCount).toBe(2);
  });

  it('handles timezone boundary (11:59 PM PKT vs 12:00 AM UTC)', () => {
    // 2026-11-30T18:59:00Z = 2026-11-30T23:59:00+05:00 → November
    // 2026-11-30T19:01:00Z = 2026-12-01T00:01:00+05:00 → December
    const rides = [
      makeRide({ startedAt: '2026-11-30T18:59:00Z' }),
      makeRide({ startedAt: '2026-11-30T19:01:00Z' }),
    ];
    const groups = groupByMonth(rides);
    expect(groups).toHaveLength(2);
    const labels = groups.map((g) => g.label);
    expect(labels.some((l) => l.includes('November'))).toBe(true);
    expect(labels.some((l) => l.includes('December'))).toBe(true);
  });
});

describe('sumTotals', () => {
  it('returns zeros for empty array', () => {
    const t = sumTotals([]);
    expect(t.distanceM).toBe(0);
    expect(t.movingS).toBe(0);
    expect(t.rideCount).toBe(0);
  });

  it('sums correctly across multiple rides', () => {
    const rides = [
      makeRide({ distanceM: 3_000, movingS: 600 }),
      makeRide({ distanceM: 7_000, movingS: 1_200 }),
    ];
    const t = sumTotals(rides);
    expect(t.distanceM).toBe(10_000);
    expect(t.movingS).toBe(1_800);
    expect(t.rideCount).toBe(2);
  });
});

describe('formatDuration', () => {
  it('formats < 1 hour as "X min"', () => {
    expect(formatDuration(600)).toBe('10 min');
    expect(formatDuration(3599)).toBe('59 min');
  });

  it('formats ≥ 1 hour as "Xh Ym"', () => {
    expect(formatDuration(3600)).toBe('1h 0m');
    expect(formatDuration(5400)).toBe('1h 30m');
    expect(formatDuration(7384)).toBe('2h 3m');
  });
});
