/**
 * After a ride is published, changes that affect where/when riders must be become automatic "system" updates
 * ("Time changed from Sat 7:00 to Sat 7:30") that notify everyone going or maybe. Cosmetic edits (title, cover,
 * rules wording) are saved silently.
 */
import type { EventDraft } from './types';

export type ChangeNote =
  | { kind: 'time'; from: string; to: string }
  | { kind: 'meet'; from: string; to: string }
  | { kind: 'route'; distanceM: number | null }
  | { kind: 'dest'; from: string | null; to: string | null };

const sameSpot = (a: { lat: number; lng: number } | null, b: { lat: number; lng: number } | null) =>
  (!a && !b) || (!!a && !!b && Math.abs(a.lat - b.lat) < 1e-5 && Math.abs(a.lng - b.lng) < 1e-5);

export function diffForNotify(before: EventDraft, after: EventDraft): ChangeNote[] {
  const notes: ChangeNote[] = [];
  if (Date.parse(before.startsAt) !== Date.parse(after.startsAt)) notes.push({ kind: 'time', from: before.startsAt, to: after.startsAt });
  if (!sameSpot(before.meet, after.meet) || (before.meet?.label ?? '') !== (after.meet?.label ?? ''))
    notes.push({ kind: 'meet', from: before.meet?.label ?? '', to: after.meet?.label ?? '' });
  if (!sameSpot(before.dest, after.dest)) notes.push({ kind: 'dest', from: before.dest?.label ?? null, to: after.dest?.label ?? null });
  else if ((before.route?.polyline ?? null) !== (after.route?.polyline ?? null)) notes.push({ kind: 'route', distanceM: after.route?.distanceM ?? null });
  return notes;
}

export function formatWhen(iso: string, locale = 'en-GB'): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
}

/** English system text (stored once, shown to everyone; the app UI around it is translated). */
export function noteText(n: ChangeNote): string {
  switch (n.kind) {
    case 'time':
      return `Time changed from ${formatWhen(n.from)} to ${formatWhen(n.to)}`;
    case 'meet':
      return `Meeting point moved to ${n.to}`;
    case 'dest':
      return n.to ? `Destination changed to ${n.to}` : 'Destination removed';
    case 'route':
      return n.distanceM ? `Route updated (${Math.round(n.distanceM / 1000)} km)` : 'Route removed';
  }
}
