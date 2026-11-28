/**
 * Activity upload API & offline queue registration (F2.1).
 * Uses `onConflict: 'client_id', ignoreDuplicates: true` so retries never create duplicates.
 */
import { decodePolyline } from '@dom/engine/ride';
import { getSupabase } from '@/lib/supabase';
import { registerQueueHandler } from '@/lib/queue';
import type { RideMode } from './rideStorage';

export type ActivitySavePayload = {
  client_id: string;
  bike_id: string | null;
  event_id: string | null;
  mode: RideMode;
  started_at: string;
  ended_at: string;
  distance_m: number;
  moving_s: number;
  avg_kmh: number;
  max_kmh: number;
  elev_gain_m: number;
  polyline: string;
  simulated: boolean;
};

function toLineStringWkt(polyline: string): string | null {
  if (!polyline) return null;
  const pts = decodePolyline(polyline);
  if (pts.length < 2) return null;
  const coords = pts.map((p) => `${p.lng} ${p.lat}`).join(', ');
  return `SRID=4326;LINESTRING(${coords})`;
}

export async function saveActivityRemote(payload: ActivitySavePayload): Promise<void> {
  const sb = getSupabase();
  const { data: userData, error: userErr } = await sb.auth.getUser();
  if (userErr || !userData.user) throw new Error(userErr?.message ?? 'Not signed in');

  const pathWkt = toLineStringWkt(payload.polyline);
  const { error } = await sb.from('activities').upsert(
    {
      ...payload,
      user_id: userData.user.id,
      ...(pathWkt ? { path: pathWkt } : {}),
    },
    { onConflict: 'client_id', ignoreDuplicates: true },
  );
  if (error) throw new Error(error.message);
}

let registered = false;
export function ensureActivityQueueHandler(): void {
  if (registered) return;
  registered = true;
  registerQueueHandler('activity.save', async (item) => {
    await saveActivityRemote(item.payload as ActivitySavePayload);
  });
}

