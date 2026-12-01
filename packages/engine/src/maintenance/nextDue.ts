/**
 * When is a service next due? (F6.3). Pure: no clock, no storage; today and the odometer are passed in.
 * "Whichever comes first": a reminder can have a distance interval, a time interval, or both.
 */
export type DueStatus = 'ok' | 'soon' | 'due' | 'overdue';

export type NextDueInput = {
  intervalKm?: number | null;
  intervalDays?: number | null;
  /** odometer and calendar day of the last time it was done (or when the reminder was set up) */
  lastKm: number;
  lastDate: string; // YYYY-MM-DD
  odometerKm: number;
  today: string; // YYYY-MM-DD
};

export type NextDue = {
  status: DueStatus;
  dueKm: number | null;
  dueDate: string | null;
  /** negative = overdue */
  kmLeft: number | null;
  daysLeft: number | null;
  /** which interval decides the status */
  basis: 'km' | 'date' | null;
};

const DAY = 86_400_000;
const SOON_FRACTION = 0.1; // "due soon" = within 10% of the distance interval
const SOON_DAYS = 7;

const dayNumber = (iso: string): number => {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(y!, m! - 1, d!) / DAY);
};
const dayString = (n: number): string => new Date(n * DAY).toISOString().slice(0, 10);

const rank: Record<DueStatus, number> = { ok: 0, soon: 1, due: 2, overdue: 3 };

export function nextDue(i: NextDueInput): NextDue {
  const hasKm = i.intervalKm != null && i.intervalKm > 0;
  const hasDays = i.intervalDays != null && i.intervalDays > 0;
  if (!hasKm && !hasDays) return { status: 'ok', dueKm: null, dueDate: null, kmLeft: null, daysLeft: null, basis: null };

  const dueKm = hasKm ? i.lastKm + i.intervalKm! : null;
  const kmLeft = dueKm == null ? null : Math.round((dueKm - i.odometerKm) * 10) / 10;
  const dueDay = hasDays ? dayNumber(i.lastDate) + i.intervalDays! : null;
  const daysLeft = dueDay == null ? null : dueDay - dayNumber(i.today);

  const kmStatus: DueStatus | null = kmLeft == null ? null : kmLeft < 0 ? 'overdue' : kmLeft === 0 ? 'due' : kmLeft <= i.intervalKm! * SOON_FRACTION ? 'soon' : 'ok';
  const dateStatus: DueStatus | null = daysLeft == null ? null : daysLeft < 0 ? 'overdue' : daysLeft === 0 ? 'due' : daysLeft <= SOON_DAYS ? 'soon' : 'ok';

  const useDate = dateStatus != null && (kmStatus == null || rank[dateStatus] > rank[kmStatus]);
  return {
    status: (useDate ? dateStatus : kmStatus)!,
    dueKm, dueDate: dueDay == null ? null : dayString(dueDay), kmLeft, daysLeft,
    basis: useDate ? 'date' : 'km',
  };
}

/** Kilometres driven since the last full-tank fill-up, per litre. See kmPerLitre. */
export type FuelFill = { odometerKm: number; litres: number; fullTank: boolean };

/**
 * km/L from full-tank to full-tank fills: distance between two full fills divided by the litres put in AFTER the first
 * (partial fills in between add their litres; the very first fill only sets the starting point). null until there are 2 full fills.
 */
export function kmPerLitre(fills: FuelFill[]): number | null {
  const sorted = [...fills].filter((f) => f.litres > 0).sort((a, b) => a.odometerKm - b.odometerKm);
  let startKm: number | null = null;
  let litres = 0;
  let km = 0;
  let used = 0;
  for (const f of sorted) {
    if (startKm == null) {
      if (f.fullTank) startKm = f.odometerKm;
      continue;
    }
    litres += f.litres;
    if (f.fullTank) {
      km += f.odometerKm - startKm;
      used += litres;
      startKm = f.odometerKm;
      litres = 0;
    }
  }
  return used > 0 && km > 0 ? Math.round((km / used) * 10) / 10 : null;
}
