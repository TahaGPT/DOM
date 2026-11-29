import { calendarPayload, googleCalendarUrl } from '../calendar';
import { reminderTimes } from '../reminders';

jest.mock('expo-notifications', () => ({ SchedulableTriggerInputTypes: { DATE: 'date' } }));

const ev = {
  title: 'Murree Breakfast Run',
  startsAt: '2026-12-05T02:00:00Z',
  meet: { lat: 33.72148, lng: 73.04329, label: 'Zero Point, G-7' },
  dest: { lat: 33.907, lng: 73.39, label: 'Murree' },
  route: { polyline: 'x', distanceM: 55000, durationS: 4620 },
  shareCode: 'ABC234',
};

it('the calendar event has the meeting point with coordinates and a 1-hour alarm', () => {
  const p = calendarPayload(ev, 'https://dom-live/r/ABC234');
  expect(p.location).toBe('Zero Point, G-7 (33.72148, 73.04329)');
  expect(p.alarms).toEqual([{ relativeOffset: -60 }]);
  expect(p.notes).toContain('Destination: Murree');
  expect(p.notes).toContain('Route: 55 km');
  expect(p.endDate.getTime() - p.startDate.getTime()).toBe(4620_000 + 30 * 60_000);
  expect(googleCalendarUrl(p)).toContain('dates=20261205T020000Z%2F');
});

it('reminders are 24 h and 1 h before, skipping times already past', () => {
  const start = '2026-12-05T02:00:00Z';
  expect(reminderTimes(start, Date.parse('2026-12-01T00:00:00Z')).map((r) => r.offsetMin)).toEqual([1440, 60]);
  expect(reminderTimes(start, Date.parse('2026-12-04T23:00:00Z')).map((r) => r.offsetMin)).toEqual([60]);
  expect(reminderTimes(start, Date.parse('2026-12-05T01:30:00Z'))).toEqual([]);
});
