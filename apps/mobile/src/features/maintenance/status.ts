/** Turns saved rules + history into "what is due" for one bike (F6.3). Pure; the engine does the date and distance maths. */
import { nextDue, type DueStatus, type NextDue, type ServiceType } from '@dom/engine/maintenance';
import type { ReminderRule, ServiceRecord } from './api';

export type ServiceStatus = {
  type: ServiceType;
  rule: ReminderRule;
  /** where counting started: the last time it was done, or when the reminder was set up */
  lastKm: number;
  lastDate: string;
  lastFrom: 'record' | 'setup';
  due: NextDue;
};

export const URGENCY: Record<DueStatus, number> = { overdue: 0, due: 1, soon: 2, ok: 3 };

export function buildStatuses(rules: ReminderRule[], records: ServiceRecord[], odometerKm: number, today: string): ServiceStatus[] {
  return rules
    .map((rule) => {
      const last = records.filter((r) => r.type === rule.type).sort((a, b) => (a.doneOn === b.doneOn ? b.odometerKm - a.odometerKm : a.doneOn < b.doneOn ? 1 : -1))[0];
      const lastKm = last ? last.odometerKm : rule.baseKm;
      const lastDate = last ? last.doneOn : rule.baseDate;
      return { type: rule.type, rule, lastKm, lastDate, lastFrom: last ? ('record' as const) : ('setup' as const), due: nextDue({ intervalKm: rule.intervalKm, intervalDays: rule.intervalDays, lastKm, lastDate, odometerKm, today }) };
    })
    .sort((a, b) => URGENCY[a.due.status] - URGENCY[b.due.status] || (a.due.kmLeft ?? 1e9) - (b.due.kmLeft ?? 1e9));
}

/** What the status line says, as i18n key + params: "Due in 157 km", "Due now", "Overdue by 200 km", "Due in 23 days". */
export function statusText(d: NextDue): { key: string; params: { km?: number; count?: number } } {
  const byDate = d.basis === 'date';
  const left = byDate ? d.daysLeft! : d.kmLeft!;
  if (d.basis == null) return { key: 'maintenance.status.none', params: {} };
  if (d.status === 'due') return { key: 'maintenance.status.dueNow', params: {} };
  if (d.status === 'overdue') return byDate ? { key: 'maintenance.status.overdueDays', params: { count: Math.abs(left) } } : { key: 'maintenance.status.overdueKm', params: { km: Math.round(Math.abs(left)) } };
  return byDate ? { key: 'maintenance.status.inDays', params: { count: left } } : { key: 'maintenance.status.inKm', params: { km: Math.round(left) } };
}

/** 0..1 of the interval already used (for the progress bar; the text always says the same in words). */
export function usedFraction(s: ServiceStatus, odometerKm: number, today: string): number {
  const parts: number[] = [];
  if (s.rule.intervalKm) parts.push((odometerKm - s.lastKm) / s.rule.intervalKm);
  if (s.rule.intervalDays) {
    const days = (Date.parse(today) - Date.parse(s.lastDate)) / 86_400_000;
    parts.push(days / s.rule.intervalDays);
  }
  return Math.max(0, Math.min(1, Math.max(...parts, 0)));
}
