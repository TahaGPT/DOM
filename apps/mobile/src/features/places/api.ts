import { getSupabase } from '@/lib/supabase';
import type { Place, PlaceCategory, PlaceSource } from './types';

type Row = {
  id: string; name: string; category: string; distance_m?: number | null; bearing?: number | null; lat: number; lng: number;
  phone: string | null; address: string | null; opening_hours: string | null; source: string; verified_at: string;
  partner_tier: string | null; emergency: boolean;
};

export const toPlace = (r: Row): Place => ({
  id: r.id, name: r.name, category: r.category as PlaceCategory, distanceM: r.distance_m ?? null, bearingDeg: r.bearing ?? null,
  lat: r.lat, lng: r.lng, phone: r.phone, address: r.address, openingHours: r.opening_hours, source: r.source as PlaceSource,
  verifiedAt: r.verified_at, partnerTier: r.partner_tier, emergency: r.emergency,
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
