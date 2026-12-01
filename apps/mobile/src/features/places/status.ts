import type { IconName } from '@/design/components/icons';
import { openStatus } from './openNow';
import type { Place } from './types';

export type PlaceStatus = {
  tone: 'ok' | 'neutral' | 'caution';
  icon: IconName;
  /** i18n key under places.status, with its params */
  key: 'open' | 'openUntil' | 'closed' | 'closedUntil' | 'unknown';
  params: { at?: string };
  open: boolean | null;
};

/** One word + icon + colour (never colour alone). Unknown hours say so; they are not guessed. */
export function placeStatus(place: Pick<Place, 'openingHours'>, now: Date = new Date()): PlaceStatus {
  const s = openStatus(place.openingHours, now);
  if (s.state === 'open') return s.closesAt ? { tone: 'ok', icon: 'check', key: 'openUntil', params: { at: s.closesAt }, open: true } : { tone: 'ok', icon: 'check', key: 'open', params: {}, open: true };
  if (s.state === 'closed') return s.opensAt ? { tone: 'caution', icon: 'clock', key: 'closedUntil', params: { at: s.opensAt }, open: false } : { tone: 'caution', icon: 'clock', key: 'closed', params: {}, open: false };
  return { tone: 'neutral', icon: 'info', key: 'unknown', params: {}, open: null };
}
