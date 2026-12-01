import type { IconName } from '@/design/components/icons';
import { openStatus } from './openNow';
import { agoShort, minutesAgo } from './trust';
import type { Place } from './types';

export type PlaceStatus = {
  tone: 'ok' | 'neutral' | 'caution';
  icon: IconName;
  /** i18n key under places.status, with its params */
  key: 'open' | 'openUntil' | 'closed' | 'closedUntil' | 'unknown' | 'openConfirmed' | 'closedConfirmed';
  params: { at?: string; ago?: string };
  open: boolean | null;
};

/** One word + icon + colour (never colour alone). Unknown hours say so; they are not guessed. */
export function placeStatus(place: Pick<Place, 'openingHours'> & Partial<Pick<Place, 'checkinState' | 'checkinAt'>>, now: Date = new Date()): PlaceStatus {
  // a rider check-in from the last 3 hours beats the listed hours
  const m = minutesAgo(place.checkinAt ?? null, now);
  if (place.checkinState && m != null && m <= 180) {
    const ago = agoShort(m);
    return place.checkinState === 'open'
      ? { tone: 'ok', icon: 'check', key: 'openConfirmed', params: { ago }, open: true }
      : { tone: 'caution', icon: 'clock', key: 'closedConfirmed', params: { ago }, open: false };
  }
  const s = openStatus(place.openingHours, now);
  if (s.state === 'open') return s.closesAt ? { tone: 'ok', icon: 'check', key: 'openUntil', params: { at: s.closesAt }, open: true } : { tone: 'ok', icon: 'check', key: 'open', params: {}, open: true };
  if (s.state === 'closed') return s.opensAt ? { tone: 'caution', icon: 'clock', key: 'closedUntil', params: { at: s.opensAt }, open: false } : { tone: 'caution', icon: 'clock', key: 'closed', params: {}, open: false };
  return { tone: 'neutral', icon: 'info', key: 'unknown', params: {}, open: null };
}
