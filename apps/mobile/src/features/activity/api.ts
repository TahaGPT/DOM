/**
 * Activity API (F2.5): fetch, update, and delete activities from Supabase.
 */
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import type { LocalActivitySummary } from '@/features/ride/rideStorage';

export type ActivityVisibility = 'public' | 'followers' | 'private';

export type ActivityRecord = LocalActivitySummary & {
  id: string;
  userId: string;
  title: string | null;
  notes: string | null;
  visibility: ActivityVisibility;
  deletedAt: string | null;
};

export type ActivityUpdateInput = {
  title?: string | null;
  notes?: string | null;
  visibility?: ActivityVisibility;
};

/** Fetch the user's activity history from Supabase (newest first, non-deleted). */
export async function fetchActivities(): Promise<ActivityRecord[]> {
  if (!isSupabaseConfigured()) return [];
  const sb = getSupabase();
  const { data, error } = await sb
    .from('activities')
    .select('*')
    .is('deleted_at', null)
    .order('started_at', { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []).map(rowToRecord);
}

/** Fetch a single activity by its client_id. */
export async function fetchActivity(clientId: string): Promise<ActivityRecord | null> {
  if (!isSupabaseConfigured()) return null;
  const sb = getSupabase();
  const { data, error } = await sb
    .from('activities')
    .select('*')
    .eq('client_id', clientId)
    .single();
  if (error) return null;
  return data ? rowToRecord(data) : null;
}

/** Update title / notes / visibility of an activity. */
export async function updateActivity(
  clientId: string,
  input: ActivityUpdateInput,
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const sb = getSupabase();
  const { error } = await sb
    .from('activities')
    .update({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
    })
    .eq('client_id', clientId);
  if (error) throw new Error(error.message);
}

/** Soft-delete an activity (sets deleted_at = now()). */
export async function deleteActivity(clientId: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const sb = getSupabase();
  const { error } = await sb
    .from('activities')
    .update({ deleted_at: new Date().toISOString() })
    .eq('client_id', clientId);
  if (error) throw new Error(error.message);
}

function rowToRecord(row: Record<string, any>): ActivityRecord {
  return {
    id: row.id,
    userId: row.user_id,
    clientId: row.client_id,
    bikeId: row.bike_id ?? null,
    eventId: row.event_id ?? null,
    mode: row.mode,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    distanceM: row.distance_m ?? 0,
    movingS: row.moving_s ?? 0,
    avgKmh: row.avg_kmh ?? 0,
    maxKmh: row.max_kmh ?? 0,
    elevGainM: row.elev_gain_m ?? 0,
    polyline: row.polyline ?? '',
    simulated: row.simulated ?? false,
    queueItemId: null,
    title: row.title ?? null,
    notes: row.notes ?? null,
    visibility: (row.visibility as ActivityVisibility) ?? 'private',
    deletedAt: row.deleted_at ?? null,
  };
}
