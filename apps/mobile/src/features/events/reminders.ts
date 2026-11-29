/** Local reminders 24 h and 1 h before a ride the rider is going to (F4.2). Works offline; no server involved. */
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { kv } from '@/lib/kv';

const KEY = (eventId: string) => `event.reminders.${eventId}`;
export const REMINDER_OFFSETS_MIN = [24 * 60, 60] as const;

/** Reminder times still in the future (a ride 3 h away gets only the 1 h reminder). */
export function reminderTimes(startsAtIso: string, now = Date.now()): { offsetMin: number; at: Date }[] {
  const start = Date.parse(startsAtIso);
  return REMINDER_OFFSETS_MIN.map((offsetMin) => ({ offsetMin, at: new Date(start - offsetMin * 60_000) })).filter((r) => r.at.getTime() > now + 60_000);
}

export async function scheduleReminders(eventId: string, title: string, startsAtIso: string, now = Date.now()): Promise<number> {
  if (Platform.OS === 'web') return 0;
  await cancelReminders(eventId);
  const ids: string[] = [];
  for (const r of reminderTimes(startsAtIso, now)) {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body: r.offsetMin >= 24 * 60 ? 'Your group ride is tomorrow. Check your bike and fuel.' : 'Your group ride starts in 1 hour.',
        data: { type: 'event_reminder', eventId, route: `/event/${eventId}` },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: 'ride_alerts' },
    });
    ids.push(id);
  }
  kv.setJson(KEY(eventId), ids);
  return ids.length;
}

export async function cancelReminders(eventId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  for (const id of kv.getJson<string[]>(KEY(eventId), [])) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
  kv.remove(KEY(eventId));
}
