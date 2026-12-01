/** Local renewal reminders at 30 / 7 / 1 days before a document expires (F6.5). Nothing leaves the phone. */
import * as Notifications from 'expo-notifications';
import { parseDay, REMINDER_DAYS } from './expiry';

export type PlannedReminder = { daysBefore: number; at: Date };

/** The reminder times (09:00 local) that are still in the future. Pure, so it can be tested with a fake clock. */
export function plannedReminders(expiryDate: string | null, now: Date = new Date()): PlannedReminder[] {
  const e = parseDay(expiryDate);
  if (!e) return [];
  return REMINDER_DAYS.map((daysBefore) => ({ daysBefore, at: new Date(e.getFullYear(), e.getMonth(), e.getDate() - daysBefore, 9, 0, 0) })).filter((r) => r.at.getTime() > now.getTime());
}

export async function cancelReminders(ids: string[]): Promise<void> {
  await Promise.all(
    ids.map(async (id) => {
      try {
        await Notifications.cancelScheduledNotificationAsync(id);
      } catch {
        // already fired or gone
      }
    }),
  );
}

/** Cancels the old ones and schedules the new ones. Returns the new ids (empty when notifications are off). */
export async function rescheduleReminders(
  oldIds: string[],
  expiryDate: string | null,
  text: (daysBefore: number) => { title: string; body: string },
  now: Date = new Date(),
): Promise<string[]> {
  await cancelReminders(oldIds);
  const plan = plannedReminders(expiryDate, now);
  if (plan.length === 0) return [];
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return [];
    const ids: string[] = [];
    for (const r of plan) {
      const { title, body } = text(r.daysBefore);
      ids.push(await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at } }));
    }
    return ids;
  } catch {
    return [];
  }
}
