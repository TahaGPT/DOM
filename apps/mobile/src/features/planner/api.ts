/** Place lookup along a route (F7.6): every active place in a box, from the existing `pois_bbox` function (read-only, places are public data). */
import { getSupabase } from '@/lib/supabase';
import type { Box } from './geo';
import type { PackPlace } from './offlinePacks';

type Row = { id: string; name: string; category: string; lat: number; lng: number; phone: string | null; opening_hours: string | null; source: string; verified_at: string };

export async function fetchPoisInBox(box: Box, categories: string[] | null): Promise<PackPlace[]> {
  const { data, error } = await getSupabase().rpc('pois_bbox', { p_min_lng: box.minLng, p_min_lat: box.minLat, p_max_lng: box.maxLng, p_max_lat: box.maxLat, p_categories: categories });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map((r) => ({ id: r.id, name: r.name, category: r.category, lat: r.lat, lng: r.lng, phone: r.phone, openingHours: r.opening_hours, source: r.source, verifiedAt: r.verified_at }));
}
