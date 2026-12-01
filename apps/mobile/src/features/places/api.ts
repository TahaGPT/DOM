import { getSupabase } from '@/lib/supabase';
import type { Place, PlaceCategory, PlaceSource } from './types';

type Row = {
  id: string; name: string; category: string; distance_m?: number | null; bearing?: number | null; lat: number; lng: number;
  phone: string | null; address: string | null; opening_hours: string | null; source: string; verified_at: string;
  partner_tier: string | null; emergency: boolean;
  note?: string | null; confirm_count?: number; last_confirmed_at?: string | null; mine?: boolean | null; checkin_state?: string | null; checkin_at?: string | null;
};

export const toPlace = (r: Row): Place => ({
  id: r.id, name: r.name, category: r.category as PlaceCategory, distanceM: r.distance_m ?? null, bearingDeg: r.bearing ?? null,
  lat: r.lat, lng: r.lng, phone: r.phone, address: r.address, openingHours: r.opening_hours, source: r.source as PlaceSource,
  verifiedAt: r.verified_at, partnerTier: r.partner_tier, emergency: r.emergency,
  note: r.note ?? null, confirmCount: r.confirm_count ?? 0, lastConfirmedAt: r.last_confirmed_at ?? null, mine: !!r.mine,
  checkinState: r.checkin_state === 'open' || r.checkin_state === 'closed' ? r.checkin_state : null, checkinAt: r.checkin_at ?? null,
});

export async function fetchPlacesNearby(lat: number, lng: number, category: PlaceCategory, radiusKm: number, limit = 20): Promise<Place[]> {
  const { data, error } = await getSupabase().rpc('pois_nearby', { p_lat: lat, p_lng: lng, p_category: category, p_limit: limit, p_radius_km: radiusKm });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map(toPlace);
}

export async function fetchPlace(id: string): Promise<Place | null> {
  const { data, error } = await getSupabase().rpc('poi_get', { p_id: id });
  if (error) throw new Error(error.message);
  const row = ((data ?? []) as Row[])[0];
  return row ? toPlace(row) : null;
}

export type SpotError = 'rate_limited' | 'bad_name' | 'not_allowed_text' | 'offline' | 'unknown';
export function classifySpotError(e: unknown): SpotError {
  const m = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
  if (/RATE_LIMITED/.test(m)) return 'rate_limited';
  if (/BAD_NAME/.test(m)) return 'bad_name';
  if (/NOT_ALLOWED_TEXT/.test(m)) return 'not_allowed_text';
  if (/fetch|network|offline/i.test(m)) return 'offline';
  return 'unknown';
}

export async function findDuplicates(lat: number, lng: number, category: string): Promise<{ id: string; name: string; source: string }[]> {
  const { data, error } = await getSupabase().rpc('community_duplicates', { p_lat: lat, p_lng: lng, p_category: category });
  if (error) throw new Error(error.message);
  return (data ?? []) as { id: string; name: string; source: string }[];
}

export async function addSpot(s: { category: string; name: string; lat: number; lng: number; phone?: string; note?: string; hours?: string }): Promise<string> {
  const { data, error } = await getSupabase().rpc('add_community_spot', { p_category: s.category, p_name: s.name, p_lat: s.lat, p_lng: s.lng, p_phone: s.phone || null, p_note: s.note || null, p_hours: s.hours || null });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function reportPlace(id: string, kind: 'confirm' | 'closed' | 'wrong_location'): Promise<void> {
  const { error } = await getSupabase().rpc('report_place', { p_poi: id, p_kind: kind });
  if (error) throw new Error(error.message);
}

export type CheckInError = 'too_far' | 'already' | 'unknown';
export const classifyCheckInError = (e: unknown): CheckInError => {
  const m = e instanceof Error ? e.message : '';
  return /TOO_FAR/.test(m) ? 'too_far' : /ALREADY_CHECKED_IN/.test(m) ? 'already' : 'unknown';
};
export async function checkInPlace(id: string, state: 'open' | 'closed', lat: number, lng: number): Promise<void> {
  const { error } = await getSupabase().rpc('check_in_place', { p_poi: id, p_state: state, p_lat: lat, p_lng: lng });
  if (error) throw new Error(error.message);
}
