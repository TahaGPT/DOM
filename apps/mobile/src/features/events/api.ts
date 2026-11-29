/**
 * Events API (F4.1):
 *   - Create/update draft, publish, fetch hosted events, post update + push-fanout,
 *     edit with automatic system diff updates, cancel with reason + notify, cover upload.
 */
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { useSession } from '@/features/auth/session';
import type { EventDraft, EventPace, EventBikeClass, EventVisibility, CoverPreset } from './createStore';
import { diffEventChanges } from './editDiff';
import { decodePolyline6, toWktLineString, type WaypointStop } from './routing';

export type HostedEvent = {
  id: string;
  hostId: string;
  title: string;
  startsAt: string;
  coverPreset: CoverPreset | null;
  coverPath: string | null;
  meetLat: number | null;
  meetLng: number | null;
  meetName: string | null;
  destLat: number | null;
  destLng: number | null;
  destName: string | null;
  waypoints: WaypointStop[];
  routePolyline: string | null;
  distanceM: number | null;
  durationS: number | null;
  pace: EventPace;
  bikeClass: EventBikeClass;
  capacity: number | null;
  visibility: EventVisibility;
  requiresApproval: boolean;
  rules: string | null;
  shareCode: string;
  status: 'draft' | 'published' | 'active' | 'ended' | 'cancelled';
  cancelReason: string | null;
};

export type EventUpdateItem = {
  id: string;
  eventId: string;
  kind: 'host' | 'system';
  body: string;
  createdAt: string;
};

export type EventAttendeeItem = {
  id: string;
  userId: string;
  status: 'going' | 'maybe' | 'pending' | 'declined';
  createdAt: string;
};

const BASE32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateShareCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += BASE32.charAt(Math.floor(Math.random() * BASE32.length));
  }
  return code;
}

function mapEventRow(row: Record<string, unknown>): HostedEvent {
  return {
    id: String(row.id),
    hostId: String(row.host_id),
    title: String(row.title),
    startsAt: String(row.starts_at),
    coverPreset: (row.cover_preset as CoverPreset | null) ?? null,
    coverPath: (row.cover_path as string | null) ?? null,
    meetLat: (row.meet_lat as number | null) ?? null,
    meetLng: (row.meet_lng as number | null) ?? null,
    meetName: (row.meet_name as string | null) ?? null,
    destLat: (row.dest_lat as number | null) ?? null,
    destLng: (row.dest_lng as number | null) ?? null,
    destName: (row.dest_name as string | null) ?? null,
    waypoints: Array.isArray(row.waypoints) ? (row.waypoints as WaypointStop[]) : [],
    routePolyline: (row.route_polyline as string | null) ?? null,
    distanceM: (row.distance_m as number | null) ?? null,
    durationS: (row.duration_s as number | null) ?? null,
    pace: (row.pace as EventPace) ?? 'steady',
    bikeClass: (row.bike_class as EventBikeClass) ?? 'any',
    capacity: (row.capacity as number | null) ?? null,
    visibility: (row.visibility as EventVisibility) ?? 'public',
    requiresApproval: Boolean(row.requires_approval),
    rules: (row.rules as string | null) ?? null,
    shareCode: String(row.share_code),
    status: (row.status as HostedEvent['status']) ?? 'draft',
    cancelReason: (row.cancel_reason as string | null) ?? null,
  };
}

function draftToDbPayload(draft: EventDraft, hostId: string, status: 'draft' | 'published') {
  let routeWkt: string | null = null;
  if (draft.routePolyline && !draft.skipRoute) {
    const pts = decodePolyline6(draft.routePolyline);
    if (pts.length >= 2) routeWkt = toWktLineString(pts);
  }

  return {
    host_id: hostId,
    title: draft.title.trim(),
    starts_at: draft.startsAtIso,
    cover_preset: draft.coverPreset,
    cover_path: draft.coverPath,
    meet_lat: draft.meetLat,
    meet_lng: draft.meetLng,
    meet_name: draft.meetName.trim() || null,
    dest_lat: draft.destLat,
    dest_lng: draft.destLng,
    dest_name: draft.destName.trim() || null,
    waypoints: draft.waypoints,
    route: routeWkt,
    route_polyline: draft.skipRoute ? null : draft.routePolyline,
    distance_m: draft.skipRoute ? null : draft.distanceM,
    duration_s: draft.skipRoute ? null : draft.durationS,
    pace: draft.pace,
    bike_class: draft.bikeClass,
    capacity: draft.capacity,
    visibility: draft.visibility,
    requires_approval: draft.requiresApproval,
    rules: draft.rules.trim() || null,
    share_code: draft.shareCode ?? generateShareCode(),
    status,
  };
}

export async function uploadCoverImage(localUri: string): Promise<string | null> {
  const uid = useSession.getState().userId;
  if (!uid || !isSupabaseConfigured()) return null;
  try {
    const res = await fetch(localUri);
    const blob = await res.blob();
    const path = `${uid}/${Date.now()}.jpg`;
    const sb = getSupabase();
    const { error } = await sb.storage.from('covers').upload(path, blob, {
      contentType: 'image/jpeg',
      upsert: true,
    });
    if (error) return null;
    return path;
  } catch {
    return null;
  }
}

export async function saveServerDraft(draft: EventDraft): Promise<{ id: string; shareCode: string }> {
  const uid = useSession.getState().userId;
  if (!uid) throw new Error('Not signed in');
  if (!isSupabaseConfigured()) {
    return { id: draft.serverId ?? `local-${Date.now()}`, shareCode: draft.shareCode ?? generateShareCode() };
  }

  const sb = getSupabase();
  const payload = draftToDbPayload(draft, uid, 'draft');

  if (draft.serverId) {
    const { data, error } = await sb
      .from('events')
      .update(payload)
      .eq('id', draft.serverId)
      .eq('host_id', uid)
      .select('id,share_code')
      .single();
    if (error) throw error;
    return { id: String(data.id), shareCode: String(data.share_code) };
  }

  const { data, error } = await sb
    .from('events')
    .insert(payload)
    .select('id,share_code')
    .single();
  if (error) throw error;
  return { id: String(data.id), shareCode: String(data.share_code) };
}

export async function publishEvent(draft: EventDraft): Promise<HostedEvent> {
  const uid = useSession.getState().userId;
  if (!uid) throw new Error('Not signed in');

  let coverPath = draft.coverPath;
  if (!coverPath && draft.coverLocalUri) {
    coverPath = await uploadCoverImage(draft.coverLocalUri);
  }

  if (!isSupabaseConfigured()) {
    return {
      id: draft.serverId ?? `local-${Date.now()}`,
      hostId: uid,
      title: draft.title.trim(),
      startsAt: draft.startsAtIso,
      coverPreset: draft.coverPreset,
      coverPath,
      meetLat: draft.meetLat,
      meetLng: draft.meetLng,
      meetName: draft.meetName.trim() || null,
      destLat: draft.destLat,
      destLng: draft.destLng,
      destName: draft.destName.trim() || null,
      waypoints: draft.waypoints,
      routePolyline: draft.skipRoute ? null : draft.routePolyline,
      distanceM: draft.skipRoute ? null : draft.distanceM,
      durationS: draft.skipRoute ? null : draft.durationS,
      pace: draft.pace,
      bikeClass: draft.bikeClass,
      capacity: draft.capacity,
      visibility: draft.visibility,
      requiresApproval: draft.requiresApproval,
      rules: draft.rules.trim() || null,
      shareCode: draft.shareCode ?? generateShareCode(),
      status: 'published',
      cancelReason: null,
    };
  }

  const sb = getSupabase();
  const payload = draftToDbPayload({ ...draft, coverPath }, uid, 'published');

  if (draft.serverId) {
    const { data, error } = await sb
      .from('events')
      .update(payload)
      .eq('id', draft.serverId)
      .eq('host_id', uid)
      .select('*')
      .single();
    if (error) throw error;
    return mapEventRow(data as Record<string, unknown>);
  }

  const { data, error } = await sb
    .from('events')
    .insert(payload)
    .select('*')
    .single();
  if (error) throw error;
  return mapEventRow(data as Record<string, unknown>);
}

export async function fetchMyHostedEvents(): Promise<HostedEvent[]> {
  const uid = useSession.getState().userId;
  if (!uid || !isSupabaseConfigured()) return [];
  const sb = getSupabase();
  const { data, error } = await sb
    .from('events')
    .select('*')
    .eq('host_id', uid)
    .order('starts_at', { ascending: true });
  if (error) return [];
  return (data ?? []).map((r) => mapEventRow(r as Record<string, unknown>));
}

export async function fetchEventForManage(eventId: string): Promise<{
  event: HostedEvent | null;
  updates: EventUpdateItem[];
  attendees: EventAttendeeItem[];
}> {
  if (!isSupabaseConfigured()) {
    return { event: null, updates: [], attendees: [] };
  }
  const sb = getSupabase();
  const [{ data: ev }, { data: upd }, { data: att }] = await Promise.all([
    sb.from('events').select('*').eq('id', eventId).maybeSingle(),
    sb
      .from('event_updates')
      .select('id,event_id,kind,body,created_at')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false }),
    sb
      .from('event_attendees')
      .select('id,user_id,status,created_at')
      .eq('event_id', eventId)
      .order('created_at', { ascending: true }),
  ]);

  return {
    event: ev ? mapEventRow(ev as Record<string, unknown>) : null,
    updates: (upd ?? []).map((u: Record<string, unknown>) => ({
      id: String(u.id),
      eventId: String(u.event_id),
      kind: (u.kind as 'host' | 'system') ?? 'host',
      body: String(u.body),
      createdAt: String(u.created_at),
    })),
    attendees: (att ?? []).map((a: Record<string, unknown>) => ({
      id: String(a.id),
      userId: String(a.user_id),
      status: (a.status as EventAttendeeItem['status']) ?? 'going',
      createdAt: String(a.created_at),
    })),
  };
}

async function triggerPushFanout(eventId: string, title: string, body: string, updateId?: string) {
  if (!isSupabaseConfigured()) return;
  try {
    const sb = getSupabase();
    await sb.functions.invoke('push-fanout', {
      body: { eventId, title, body, updateId },
    });
  } catch {
    // Non-fatal: update row is already saved
  }
}

export async function postEventUpdate(
  eventId: string,
  eventTitle: string,
  body: string,
  kind: 'host' | 'system' = 'host',
): Promise<EventUpdateItem> {
  const uid = useSession.getState().userId;
  if (!uid) throw new Error('Not signed in');
  const trimmed = body.trim().slice(0, 500);
  if (!isSupabaseConfigured()) {
    return {
      id: `upd-${Date.now()}`,
      eventId,
      kind,
      body: trimmed,
      createdAt: new Date().toISOString(),
    };
  }
  const sb = getSupabase();
  const { data, error } = await sb
    .from('event_updates')
    .insert({ event_id: eventId, author_id: uid, kind, body: trimmed })
    .select('id,event_id,kind,body,created_at')
    .single();
  if (error) throw error;
  await triggerPushFanout(eventId, eventTitle, trimmed, String(data.id));
  return {
    id: String(data.id),
    eventId: String(data.event_id),
    kind: (data.kind as 'host' | 'system') ?? kind,
    body: String(data.body),
    createdAt: String(data.created_at),
  };
}

export async function updatePublishedEvent(
  prev: HostedEvent,
  patch: Partial<{
    title: string;
    startsAt: string;
    meetName: string;
    meetLat: number | null;
    meetLng: number | null;
    routePolyline: string | null;
    rules: string | null;
  }>,
): Promise<HostedEvent> {
  const nextStarts = patch.startsAt ?? prev.startsAt;
  const nextMeetName = patch.meetName ?? prev.meetName ?? '';
  const nextMeetLat = patch.meetLat !== undefined ? patch.meetLat : prev.meetLat;
  const nextMeetLng = patch.meetLng !== undefined ? patch.meetLng : prev.meetLng;
  const nextPoly = patch.routePolyline !== undefined ? patch.routePolyline : prev.routePolyline;

  const systemMessages = diffEventChanges(
    {
      startsAtIso: prev.startsAt,
      meetName: prev.meetName ?? '',
      meetLat: prev.meetLat,
      meetLng: prev.meetLng,
      routePolyline: prev.routePolyline,
    },
    {
      startsAtIso: nextStarts,
      meetName: nextMeetName,
      meetLat: nextMeetLat,
      meetLng: nextMeetLng,
      routePolyline: nextPoly,
    },
  );

  if (!isSupabaseConfigured()) {
    return {
      ...prev,
      title: patch.title ?? prev.title,
      startsAt: nextStarts,
      meetName: nextMeetName || null,
      meetLat: nextMeetLat,
      meetLng: nextMeetLng,
      routePolyline: nextPoly,
      rules: patch.rules !== undefined ? patch.rules : prev.rules,
    };
  }

  const sb = getSupabase();
  const { data, error } = await sb
    .from('events')
    .update({
      title: patch.title ?? prev.title,
      starts_at: nextStarts,
      meet_name: nextMeetName || null,
      meet_lat: nextMeetLat,
      meet_lng: nextMeetLng,
      route_polyline: nextPoly,
      rules: patch.rules !== undefined ? patch.rules : prev.rules,
    })
    .eq('id', prev.id)
    .select('*')
    .single();
  if (error) throw error;

  const updated = mapEventRow(data as Record<string, unknown>);
  for (const msg of systemMessages) {
    await postEventUpdate(updated.id, updated.title, msg, 'system');
  }
  return updated;
}

export async function cancelEvent(event: HostedEvent, reason: string): Promise<void> {
  const trimmed = reason.trim().slice(0, 300) || 'Cancelled by organiser';
  if (!isSupabaseConfigured()) return;
  const sb = getSupabase();
  const { error } = await sb
    .from('events')
    .update({ status: 'cancelled', cancel_reason: trimmed })
    .eq('id', event.id);
  if (error) throw error;
  await postEventUpdate(event.id, event.title, `Ride cancelled: ${trimmed}`, 'system');
}

export async function setEventLifecycleStatus(
  eventId: string,
  status: 'active' | 'ended',
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const sb = getSupabase();
  const { error } = await sb.from('events').update({ status }).eq('id', eventId);
  if (error) throw error;
}
