/** Optional "your parking time is nearly up" reminder (F5.4), a local notification. */
import * as Notifications from 'expo-notifications';

export const REMINDER_OPTIONS_MIN = [30, 60, 120] as const;

export async function scheduleParkingReminder(minutes: number, title: string, body: string): Promise<string | null> {
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return null;
    return await Notifications.scheduleNotificationAsync({
      content: { title, body },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(60, Math.round(minutes * 60)) },
    });
  } catch {
    return null;
  }
}

export async function cancelParkingReminder(id: string | null): Promise<void> {
  if (!id) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // already fired or gone
  }
}
