/** Real places for RideMode quick-find and voice (F2.3 / F2.4 now use the places database instead of a fixed sample). */
import { locationHub } from '@/sim/sensors';
import { isSupabaseConfigured } from '@/lib/supabase';
import { fetchPlacesNearby } from './api';
import { readCache, writeCache } from './cache';
import type { Place, PlaceCategory } from './types';

export async function nearestPlaces(category: PlaceCategory, limit = 1, radiusKm = 25): Promise<Place[]> {
  const fix = locationHub.snapshot().latest;
  if (!fix) return [];
  try {
    if (!isSupabaseConfigured()) throw new Error('not configured');
    const places = await fetchPlacesNearby(fix.lat, fix.lng, category, radiusKm, Math.max(limit, 5));
    writeCache(fix.lat, fix.lng, category, radiusKm, places);
    return places.slice(0, limit);
  } catch {
    return (readCache(fix.lat, fix.lng, category, radiusKm)?.places ?? []).slice(0, limit);
  }
}
