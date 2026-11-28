/**
 * Week/month aggregation for ride history (F2.5).
 *
 * All dates are computed in Asia/Karachi (UTC+5) so weekly and monthly
 * boundaries match what riders see on their device clock.
 *
 * HCI: chunking (Week 3) — grouping rides by week with totals lets riders
 * glance at a summary without counting individual entries.
 */
import type { LocalActivitySummary } from '@/features/ride/rideStorage';

const TZ_OFFSET_MS = 5 * 60 * 60 * 1000; // Asia/Karachi UTC+5

/** Convert an ISO timestamp to a PKT Date. */
function toPkt(iso: string): Date {
  return new Date(new Date(iso).getTime() + TZ_OFFSET_MS);
}

/** ISO week number (Mon-based) in PKT. */
function weekKey(iso: string): string {
  const d = toPkt(iso);
  // Shift to Monday-based week
  const day = (d.getUTCDay() + 6) % 7; // Mon=0 … Sun=6
  const mon = new Date(d.getTime() - day * 86_400_000);
  return `${mon.getUTCFullYear()}-W${String(Math.ceil((mon.getUTCDate()) / 7)).padStart(2, '0')}-${mon.getUTCMonth() + 1}-${mon.getUTCDate()}`;
}

/** "YYYY-MM" in PKT. */
function monthKey(iso: string): string {
  const d = toPkt(iso);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export type RideTotals = {
  distanceM: number;
  movingS: number;
  rideCount: number;
};

export type WeekGroup = {
  weekKey: string;       // Monday's date, ISO
  startedAt: string;     // ISO of Monday 00:00 PKT (for display)
  rides: LocalActivitySummary[];
  totals: RideTotals;
};

export type MonthGroup = {
  monthKey: string;      // "YYYY-MM"
  label: string;         // "November 2026"
  weeks: WeekGroup[];
  totals: RideTotals;
};

function emptyTotals(): RideTotals {
  return { distanceM: 0, movingS: 0, rideCount: 0 };
}

function addRide(totals: RideTotals, ride: LocalActivitySummary): RideTotals {
  return {
    distanceM: totals.distanceM + ride.distanceM,
    movingS: totals.movingS + ride.movingS,
    rideCount: totals.rideCount + 1,
  };
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/**
 * Groups `activities` (sorted newest-first) into month→week sections
 * with running totals for display in the history list.
 */
export function groupByMonth(activities: LocalActivitySummary[]): MonthGroup[] {
  const monthMap = new Map<string, { weeks: Map<string, WeekGroup>; totals: RideTotals; label: string }>();

  for (const ride of activities) {
    const mk = monthKey(ride.startedAt);
    const wk = weekKey(ride.startedAt);

    if (!monthMap.has(mk)) {
      const d = toPkt(ride.startedAt);
      monthMap.set(mk, {
        weeks: new Map(),
        totals: emptyTotals(),
        label: `${MONTH_NAMES[d.getUTCMonth()]!} ${d.getUTCFullYear()}`,
      });
    }
    const monthEntry = monthMap.get(mk)!;
    monthEntry.totals = addRide(monthEntry.totals, ride);

    if (!monthEntry.weeks.has(wk)) {
      monthEntry.weeks.set(wk, {
        weekKey: wk,
        startedAt: ride.startedAt,
        rides: [],
        totals: emptyTotals(),
      });
    }
    const weekEntry = monthEntry.weeks.get(wk)!;
    weekEntry.rides.push(ride);
    weekEntry.totals = addRide(weekEntry.totals, ride);
  }

  return Array.from(monthMap.entries()).map(([mk, { weeks, totals, label }]) => ({
    monthKey: mk,
    label,
    weeks: Array.from(weeks.values()),
    totals,
  }));
}

/** Sums totals across all activities (for a quick "total this month" card). */
export function sumTotals(activities: LocalActivitySummary[]): RideTotals {
  return activities.reduce(
    (acc, r) => addRide(acc, r),
    emptyTotals(),
  );
}

/** Format moving seconds as "Xh Ym" or "Z min". */
export function formatDuration(movingS: number): string {
  if (movingS < 3600) {
    return `${Math.floor(movingS / 60)} min`;
  }
  const h = Math.floor(movingS / 3600);
  const m = Math.floor((movingS % 3600) / 60);
  return `${h}h ${m}m`;
}

