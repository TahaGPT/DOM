import type { PlaceSource } from './types';

export function formatDistance(m: number): string {
  if (m < 950) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`;
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
export const compass = (deg: number): (typeof COMPASS)[number] => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]!;

/** Rough riding time at city speed. It is an estimate, so the UI shows it with "~". */
export const etaMinutes = (m: number): number => Math.max(1, Math.round(m / 1000 / 30 * 60));

export const SOURCE_NAMES: Record<PlaceSource, string> = {
  osm: 'OpenStreetMap',
  fsq: 'Foursquare',
  community: 'Added by riders',
  partner: 'Partner',
  seed: 'Sample data (not real)',
};

export function updatedLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en', { month: 'short', year: 'numeric' });
}
