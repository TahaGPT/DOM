/**
 * Maintenance notifications (F6.3): a local notification a week before a date-based service is due, and one the first time
 * a ride takes a service into "due soon" / "due" / "overdue". Each situation notifies once (remembered on the phone).
 */
import * as Notifications from 'expo-notifications';
import { kv } from '@/lib/kv';
import { parseDay } from '@/features/documents/expiry';
import type { ServiceStatus } from './status';

const SEEN = 'maint.alerted.v1';
const SCHEDULED = 'maint.scheduled.v1';

/** Which statuses have not been announced yet. Pure apart from the memory of what was announced. */
export function newlyDue(bikeId: string, statuses: ServiceStatus[], seen: Record<string, true>): { fresh: ServiceStatus[]; seen: Record<string, true> } {
  const next = { ...seen };
  const fresh: ServiceStatus[] = [];
  for (const s of statuses) {
    if (s.due.status === 'ok') continue;
    // one notice per service, per due point, per level: a new service (new due point) can notify again
    const key = `${bikeId}.${s.type}.${s.due.dueKm ?? s.due.dueDate}.${s.due.status}`;
    if (next[key]) continue;
    next[key] = true;
    fresh.push(s);
  }
  return { fresh, seen: next };
}

export function loadSeen(): Record<string, true> {
  return kv.getJson<Record<string, true>>(SEEN, {});
}
export function saveSeen(s: Record<string, true>): void {
  kv.set(SEEN, JSON.stringify(s));
}

/** 09:00 local, 7 days before the due date, if that is still in the future. */
export function dateReminderAt(dueDate: string | null, now: Date = new Date()): Date | null {
  const d = parseDay(dueDate);
  if (!d) return null;
  const at = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7, 9, 0, 0);
  return at.getTime() > now.getTime() ? at : null;
}

type Text = (s: ServiceStatus) => { title: string; body: string };

/** Replaces this bike's scheduled date reminders with the current ones. */
export async function scheduleDateReminders(bikeId: string, statuses: ServiceStatus[], text: Text, now: Date = new Date()): Promise<void> {
  const all = kv.getJson<Record<string, string[]>>(SCHEDULED, {});
  for (const id of all[bikeId] ?? []) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
  const ids: string[] = [];
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (perm.granted) {
      for (const s of statuses) {
        const at = s.due.basis === 'date' || s.rule.intervalDays ? dateReminderAt(s.due.dueDate, now) : null;
        if (!at) continue;
        const { title, body } = text(s);
        ids.push(await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at } }));
      }
    }
  } catch {
    // notifications are a convenience: never break the screen
  }
  kv.set(SCHEDULED, JSON.stringify({ ...all, [bikeId]: ids }));
}

export async function notifyNow(title: string, body: string): Promise<void> {
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (perm.granted) await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });
  } catch {
    // ignore
  }
}
