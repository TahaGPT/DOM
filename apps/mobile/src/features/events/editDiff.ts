/**
 * Event edit diffing (F4.1):
 *   - Compares key fields (time, meeting point, route) before & after host edit.
 *   - Produces human-readable system update lines when key fields change.
 *   - Cosmetic edits (title, rules, cover, capacity) do NOT trigger attendee notifications.
 */

export type DiffableEventFields = {
  startsAtIso: string;
  meetName: string;
  meetLat: number | null;
  meetLng: number | null;
  routePolyline: string | null;
};

function formatHHMM(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function diffEventChanges(
  prev: DiffableEventFields,
  next: DiffableEventFields,
): string[] {
  const updates: string[] = [];

  if (Date.parse(prev.startsAtIso) !== Date.parse(next.startsAtIso)) {
    updates.push(`Time changed from ${formatHHMM(prev.startsAtIso)} to ${formatHHMM(next.startsAtIso)}`);
  }

  const meetMoved =
    prev.meetName.trim() !== next.meetName.trim() ||
    prev.meetLat !== next.meetLat ||
    prev.meetLng !== next.meetLng;

  if (meetMoved && next.meetName.trim()) {
    updates.push(`Meeting point changed to ${next.meetName.trim()}`);
  }

  if (prev.routePolyline !== next.routePolyline) {
    updates.push('Route updated');
  }

  return updates;
}
