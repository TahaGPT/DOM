/**
 * Add to calendar (F4.2): the ride with its meeting point (name + coordinates) and a 1-hour-before alarm.
 * Uses the phone calendar (expo-calendar); if that's unavailable (web, permission denied) it opens Google Calendar
 * pre-filled instead, so the rider is never stuck.
 */
import { Linking, Platform } from 'react-native';
import { formatKm } from './routing';
import type { EventRecord } from './types';

export type CalendarPayload = {
  title: string;
  startDate: Date;
  endDate: Date;
  location: string;
  notes: string;
  alarms: { relativeOffset: number }[];
};

export function calendarPayload(e: Pick<EventRecord, 'title' | 'startsAt' | 'meet' | 'dest' | 'route' | 'shareCode'>, link: string): CalendarPayload {
  const start = new Date(e.startsAt);
  const durationMs = e.route ? Math.max(e.route.durationS * 1000 + 30 * 60_000, 60 * 60_000) : 3 * 60 * 60_000;
  const location = e.meet ? `${e.meet.label} (${e.meet.lat.toFixed(5)}, ${e.meet.lng.toFixed(5)})` : '';
  const notes = [
    e.dest ? `Destination: ${e.dest.label}` : null,
    e.route ? `Route: ${formatKm(e.route.distanceM)}` : null,
    `Ride code: ${e.shareCode}`,
    link,
  ]
    .filter(Boolean)
    .join('\n');
  return { title: e.title, startDate: start, endDate: new Date(start.getTime() + durationMs), location, notes, alarms: [{ relativeOffset: -60 }] };
}

const gcalDate = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function googleCalendarUrl(p: CalendarPayload): string {
  const q = new URLSearchParams({ action: 'TEMPLATE', text: p.title, dates: `${gcalDate(p.startDate)}/${gcalDate(p.endDate)}`, location: p.location, details: p.notes });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

/** Returns 'added' (phone calendar) or 'opened' (Google Calendar in the browser). */
export async function addToCalendar(p: CalendarPayload): Promise<'added' | 'opened'> {
  if (Platform.OS !== 'web') {
    try {
      const Calendar = await import('expo-calendar');
      const perm = await Calendar.requestCalendarPermissionsAsync();
      if (perm.granted) {
        const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
        const target =
          (Platform.OS === 'ios' ? await Calendar.getDefaultCalendarAsync().catch(() => null) : null) ??
          cals.find((c) => c.allowsModifications && c.isPrimary) ??
          cals.find((c) => c.allowsModifications);
        if (target) {
          await Calendar.createEventAsync(target.id, { ...p, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
          return 'added';
        }
      }
    } catch {
      // fall through to the browser
    }
  }
  await Linking.openURL(googleCalendarUrl(p));
  return 'opened';
}
