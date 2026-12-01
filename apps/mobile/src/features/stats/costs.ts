/** What the bike costs (F6.3): fuel and service spending per month, and per kilometre. Pure. */
import type { FuelFill, ServiceRecord } from '@/features/maintenance/api';

export type MonthSpend = { month: string; fuel: number; service: number };

const monthOf = (day: string) => day.slice(0, 7);

/** The last `months` calendar months ending at `today` (YYYY-MM-DD), oldest first, empty months included. */
export function monthlySpend(records: ServiceRecord[], fills: FuelFill[], today: string, months = 6): MonthSpend[] {
  const [y, m] = today.split('-').map(Number) as [number, number];
  const out: MonthSpend[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push({ month: d.toISOString().slice(0, 7), fuel: 0, service: 0 });
  }
  const by = new Map(out.map((x) => [x.month, x]));
  for (const r of records) if (r.costPkr) { const b = by.get(monthOf(r.doneOn)); if (b) b.service += r.costPkr; }
  for (const f of fills) if (f.costPkr) { const b = by.get(monthOf(f.filledOn)); if (b) b.fuel += f.costPkr; }
  return out;
}

/** PKR per km over the span of logged fuel fills: money spent on fuel after the first fill ÷ distance since it. null when it cannot be known. */
export function fuelCostPerKm(fills: FuelFill[]): number | null {
  const s = [...fills].filter((f) => f.costPkr != null).sort((a, b) => a.odometerKm - b.odometerKm);
  if (s.length < 2) return null;
  const km = s[s.length - 1]!.odometerKm - s[0]!.odometerKm;
  const money = s.slice(1).reduce((t, f) => t + (f.costPkr ?? 0), 0);
  return km > 0 ? Math.round((money / km) * 10) / 10 : null;
}

export function maintenanceCsv(records: ServiceRecord[], fills: FuelFill[]): string {
  const a = records.map((r) => ['service', r.doneOn, r.type, r.odometerKm, r.costPkr ?? '', JSON.stringify(r.workshop ?? '')].join(','));
  const b = fills.map((f) => ['fuel', f.filledOn, f.fullTank ? 'full' : 'partial', f.odometerKm, f.costPkr ?? '', f.litres].join(','));
  return ['kind,date,type,odometer_km,cost_pkr,detail', ...a.sort(), ...b.sort()].join('\n');
}
