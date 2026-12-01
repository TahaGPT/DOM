/** How much to trust a place, in words (F5.3). A community spot is "unverified" until 3 different riders confirm it. */
import type { Place } from './types';

export const CONFIRMED_AT = 3;

export type Trust = { kind: 'none' } | { kind: 'unverified' } | { kind: 'confirmed'; count: number; ago: string };

export function minutesAgo(iso: string | null, now: Date = new Date()): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : Math.max(0, Math.round((now.getTime() - t) / 60_000));
}

/** "8 min", "2 h", "3 d" */
export function agoShort(min: number): string {
  if (min < 60) return `${Math.max(1, min)} min`;
  if (min < 48 * 60) return `${Math.round(min / 60)} h`;
  return `${Math.round(min / 1440)} d`;
}

export function trustOf(place: Pick<Place, 'source' | 'confirmCount' | 'lastConfirmedAt'>, now: Date = new Date()): Trust {
  if (place.source !== 'community') return { kind: 'none' };
  if (place.confirmCount < CONFIRMED_AT) return { kind: 'unverified' };
  const m = minutesAgo(place.lastConfirmedAt, now);
  return { kind: 'confirmed', count: place.confirmCount, ago: m == null ? '' : agoShort(m) };
}
