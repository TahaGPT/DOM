/**
 * Builds the context for an SOS / crash incident in ONE place (review fix 2026-11-29). Before, three call sites passed
 * the rider's PHONE NUMBER as their name ("+923001234567 may have crashed"), two hard-coded English, and a manual SOS
 * from the header pill with no ride recording sent no location at all.
 */
import i18n from 'i18next';
import { kv } from '@/lib/kv';
import { locationHub } from '@/sim/sensors';
import { reachablePhone, useSession } from '@/features/auth/session';
import { useRideStore } from '@/features/ride/rideStore';
import type { IncidentContext } from './incidentStore';

const NAME_KEY = (uid: string) => `profile.displayName.${uid}`;

/** Called whenever the profile is loaded or saved, so an SOS works offline with the rider's real name. */
export function rememberRiderName(uid: string | null | undefined, name: string | null | undefined) {
  if (!uid) return;
  const n = (name ?? '').trim();
  if (n) kv.set(NAME_KEY(uid), n);
}

export function riderNameFor(uid: string | null): string {
  return (uid && kv.get(NAME_KEY(uid))) || 'DOM Rider';
}

/** Freshest position we have: the ride's last fix, else whatever the sensor hub saw last (≤ 10 min old). */
export function bestKnownLocation(now = Date.now()): { lat: number; lng: number } | null {
  const ride = useRideStore.getState().lastFix;
  if (ride) return { lat: ride.lat, lng: ride.lng };
  const hub = locationHub.snapshot().latest;
  if (hub && now - hub.t < 10 * 60_000) return { lat: hub.lat, lng: hub.lng };
  return null;
}

export function buildIncidentContext(type: 'crash' | 'manual', now = Date.now()): IncidentContext {
  const sess = useSession.getState();
  const loc = bestKnownLocation(now);
  return {
    type,
    userId: sess.userId ?? 'anonymous',
    riderName: riderNameFor(sess.userId),
    riderPhone: reachablePhone(sess) ?? '',
    language: i18n.language === 'ur' ? 'ur' : 'en',
    eventId: useRideStore.getState().eventId ?? null,
    lat: loc?.lat ?? null,
    lng: loc?.lng ?? null,
  };
}
