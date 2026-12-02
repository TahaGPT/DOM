/**
 * "DOM Wrapped" (F7.5): a year of your own riding as a short story. Distance, rides, hours, the longest ride, the busiest month
 * and the longest run of consecutive riding days (consistency). Deliberately NO top speed and no comparison with anyone: the
 * recap celebrates riding, not racing. Days are Pakistan time (UTC+5). Simulated rides never count. Pure.
 */
import type { LocalActivitySummary } from '@/features/ride/rideStorage';

const PKT_MS = 5 * 3600_000;
const DAY_MS = 86_400_000;
const pkt = (iso: string) => new Date(new Date(iso).getTime() + PKT_MS);
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export type Wrapped = {
  year: number;
  rides: number;
  km: number;
  hours: number;
  avgKmPerRide: number;
  activeDays: number;
  longest: { km: number; day: string } | null;
  busiestMonth: { month: number; km: number } | null;
  longestStreak: number;
};

export function wrappedFor(list: LocalActivitySummary[], year: number): Wrapped {
  const mine = list.filter((a) => !a.simulated && pkt(a.startedAt).getUTCFullYear() === year);
  const days = new Set<string>();
  const months = new Array<number>(12).fill(0);
  let m = 0;
  let sec = 0;
  let longest: Wrapped['longest'] = null;
  for (const a of mine) {
    const d = pkt(a.startedAt);
    m += a.distanceM;
    sec += a.movingS;
    days.add(dayKey(d));
    months[d.getUTCMonth()]! += a.distanceM;
    if (!longest || a.distanceM > longest.km * 1000) longest = { km: a.distanceM / 1000, day: dayKey(d) };
  }
  const best = months.reduce((bi, v, i) => (v > months[bi]! ? i : bi), 0);
  const sorted = [...days].sort();
  let streak = 0;
  let run = 0;
  let prev = 0;
  for (const day of sorted) {
    const ms = Date.parse(`${day}T00:00:00Z`);
    run = prev && ms - prev === DAY_MS ? run + 1 : 1;
    prev = ms;
    streak = Math.max(streak, run);
  }
  return {
    year,
    rides: mine.length,
    km: Math.round((m / 1000) * 10) / 10,
    hours: Math.round((sec / 3600) * 10) / 10,
    avgKmPerRide: mine.length ? Math.round((m / 1000 / mine.length) * 10) / 10 : 0,
    activeDays: days.size,
    longest: longest ? { km: Math.round(longest.km * 10) / 10, day: longest.day } : null,
    busiestMonth: m > 0 ? { month: best, km: Math.round((months[best]! / 1000) * 10) / 10 } : null,
    longestStreak: streak,
  };
}

/** The years that have at least one real ride, newest first. */
export function yearsWithRides(list: LocalActivitySummary[]): number[] {
  return [...new Set(list.filter((a) => !a.simulated).map((a) => pkt(a.startedAt).getUTCFullYear()))].sort((a, b) => b - a);
}
