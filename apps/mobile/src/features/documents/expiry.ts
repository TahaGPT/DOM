/** How close a document is to expiring (F6.5). Dates are plain calendar days (YYYY-MM-DD) in the rider's own time zone. */
export type ExpiryLevel = 'ok' | 'caution' | 'sos' | 'expired' | 'none';
export type Expiry = { level: ExpiryLevel; daysLeft: number | null };

export const REMINDER_DAYS = [30, 7, 1] as const;

const DAY = 86_400_000;
export const isoDay = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Parses YYYY-MM-DD as a local calendar day. null when it is not a real date (e.g. 2027-02-30). */
export function parseDay(s: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
}

/** Whole calendar days from today to the expiry day (0 = expires today, negative = already expired). */
export function daysLeft(expiry: string, today: Date = new Date()): number | null {
  const e = parseDay(expiry);
  if (!e) return null;
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((e.getTime() - t.getTime()) / DAY);
}

/** ok: more than 30 days · caution: 30 days or fewer · sos: 7 days or fewer · expired: yesterday or earlier. */
export function expiryOf(expiry: string | null | undefined, today: Date = new Date()): Expiry {
  if (!expiry) return { level: 'none', daysLeft: null };
  const d = daysLeft(expiry, today);
  if (d == null) return { level: 'none', daysLeft: null };
  if (d < 0) return { level: 'expired', daysLeft: d };
  if (d <= 7) return { level: 'sos', daysLeft: d };
  if (d <= 30) return { level: 'caution', daysLeft: d };
  return { level: 'ok', daysLeft: d };
}
