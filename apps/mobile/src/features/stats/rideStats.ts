/**
 * Riding statistics for the You tab (F6.3 / Pro analytics): weekly bars and "this week / month / year" totals.
 * Pure: the clock is passed in. Days are Pakistan time (UTC+5), weeks start on Monday, as on the history screen.
 * Simulated rides (dev tools) never count.
 */
import type { LocalActivitySummary } from '@/features/ride/rideStorage';

const PKT_MS = 5 * 3600_000;
const DAY = 86_400_000;

export type Totals = { distanceM: number; movingS: number; rides: number };
export type WeekBucket = Totals & { /** the Monday, YYYY-MM-DD */ start: string };
export type Period = { week: Totals; month: Totals; year: Totals; longestM: number; allTime: Totals };

const pkt = (ms: number) => new Date(ms + PKT_MS);
const dayStr = (d: Date) => d.toISOString().slice(0, 10);
const mondayMs = (ms: number): number => {
  const d = pkt(ms);
  const sinceMonday = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - sinceMonday);
};
const empty = (): Totals => ({ distanceM: 0, movingS: 0, rides: 0 });
const add = (t: Totals, a: LocalActivitySummary) => {
  t.distanceM += a.distanceM;
  t.movingS += a.movingS;
  t.rides += 1;
};
const real = (list: LocalActivitySummary[]) => list.filter((a) => !a.simulated);

/** The last `weeks` weeks, oldest first, including empty weeks (a gap in riding is data too). */
export function weeklyBuckets(list: LocalActivitySummary[], nowMs: number = Date.now(), weeks = 12): WeekBucket[] {
  const thisMonday = mondayMs(nowMs);
  const out: WeekBucket[] = [];
  for (let i = weeks - 1; i >= 0; i--) out.push({ start: dayStr(new Date(thisMonday - i * 7 * DAY)), ...empty() });
  const byStart = new Map(out.map((b) => [b.start, b]));
  for (const a of real(list)) {
    const b = byStart.get(dayStr(new Date(mondayMs(new Date(a.startedAt).getTime()))));
    if (b) add(b, a);
  }
  return out;
}

export function periodTotals(list: LocalActivitySummary[], nowMs: number = Date.now()): Period {
  const now = pkt(nowMs);
  const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const yearStart = Date.UTC(now.getUTCFullYear(), 0, 1);
  const weekStart = mondayMs(nowMs);
  const p: Period = { week: empty(), month: empty(), year: empty(), allTime: empty(), longestM: 0 };
  for (const a of real(list)) {
    const t = pkt(new Date(a.startedAt).getTime()).getTime();
    add(p.allTime, a);
    p.longestM = Math.max(p.longestM, a.distanceM);
    if (t >= yearStart) add(p.year, a);
    if (t >= monthStart) add(p.month, a);
    if (t >= weekStart) add(p.week, a);
  }
  return p;
}

export const km = (m: number): number => Math.round(m / 100) / 10;
export const hours = (s: number): number => Math.round(s / 360) / 10;

export function ridesCsv(list: LocalActivitySummary[]): string {
  const rows = real(list).sort((a, b) => a.startedAt.localeCompare(b.startedAt)).map((a) => [a.startedAt, a.endedAt, km(a.distanceM), Math.round(a.movingS / 60), a.avgKmh, a.maxKmh, a.elevGainM, a.mode].join(','));
  return ['started,ended,distance_km,moving_min,avg_kmh,max_kmh,elevation_m,mode', ...rows].join('\n');
}
