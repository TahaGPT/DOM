/**
 * Supabase access for group ride events (F4.1). Hosts write through RLS-protected tables; riders read unlisted
 * rides only through `event_by_id` / `event_by_code` (security-definer RPCs). Notifications for updates are sent
 * by the `push-fanout` Edge Function, which checks that the caller hosts the ride.
 */
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/features/auth/session';
import { diffForNotify, noteText } from './editDiff';
import type { Attendee, EventDraft, EventRecord, EventStatus, EventUpdate, Place } from './types';

type Row = Record<string, unknown>;

const str = (v: unknown) => (typeof v === 'string' ? v : null);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function fromRow(r: Row): EventRecord {
  const place = (lat: unknown, lng: unknown, label: unknown): Place | null =>
    num(lat) !== null && num(lng) !== null ? { lat: num(lat)!, lng: num(lng)!, label: str(label) ?? '' } : null;
  return {
    id: String(r.id),
    hostId: String(r.host_id),
    title: String(r.title ?? ''),
    description: str(r.description) ?? '',
    coverPreset: str(r.cover_preset),
    coverPath: str(r.cover_path),
    startsAt: String(r.starts_at),
    meet: place(r.meet_lat, r.meet_lng, r.meet_label),
    dest: place(r.dest_lat, r.dest_lng, r.dest_label),
    waypoints: Array.isArray(r.waypoints) ? (r.waypoints as Place[]) : [],
    route:
      str(r.route_polyline) && num(r.distance_m) !== null
        ? { polyline: str(r.route_polyline)!, distanceM: num(r.distance_m)!, durationS: num(r.duration_s) ?? 0 }
        : null,
    pace: (str(r.pace) ?? 'steady') as EventRecord['pace'],
    bikeClass: (str(r.bike_class) ?? 'any') as EventRecord['bikeClass'],
    capacity: num(r.capacity),
    visibility: (str(r.visibility) ?? 'public') as EventRecord['visibility'],
    approvalRequired: Boolean(r.approval_required),
    rules: str(r.rules) ?? '',
    status: (str(r.status) ?? 'draft') as EventStatus,
    shareCode: String(r.share_code ?? ''),
    cancelReason: str(r.cancel_reason),
    publishedAt: str(r.published_at),
  };
}

/** Draft → columns the host is allowed to write. */
export function toColumns(d: EventDraft): Row {
  return {
    title: d.title.trim(),
    description: d.description.trim() || null,
    cover_preset: d.coverPreset,
    cover_path: d.coverPath,
    starts_at: d.startsAt,
    meet_lat: d.meet?.lat ?? null,
    meet_lng: d.meet?.lng ?? null,
    meet_label: d.meet?.label.trim() || null,
    dest_lat: d.dest?.lat ?? null,
    dest_lng: d.dest?.lng ?? null,
    dest_label: d.dest?.label.trim() || null,
    waypoints: d.waypoints,
    route_polyline: d.route?.polyline ?? null,
    distance_m: d.route?.distanceM ?? null,
    duration_s: d.route?.durationS ?? null,
    pace: d.pace,
    bike_class: d.bikeClass,
    capacity: d.capacity,
    visibility: d.visibility,
    approval_required: d.approvalRequired,
    rules: d.rules.trim() || null,
  };
}

export const toDraft = (e: EventRecord): EventDraft => ({ ...e, id: e.id, skipRoute: !e.route && !!e.dest });

function uid(): string {
  const u = useSession.getState().userId;
  if (!u) throw new Error('not_signed_in');
  return u;
}

/** Turns database errors into reasons the UI can explain (no dark patterns: the limit is stated plainly). */
export function classifyEventError(e: unknown): 'hostLimit' | 'startInPast' | 'offline' | 'generic' {
  const m = String((e as { message?: string })?.message ?? e ?? '');
  if (m.includes('HOST_LIMIT_REACHED')) return 'hostLimit';
  if (m.includes('START_IN_PAST')) return 'startInPast';
  if (/network|fetch|timeout|offline/i.test(m)) return 'offline';
  return 'generic';
}

/**
 * Saves the draft (needs a meeting point because the table requires one; before that it lives on the phone only).
 * Returns the server id.
 */
export async function saveDraft(d: EventDraft): Promise<string> {
  const sb = getSupabase();
  if (d.id) {
    const { error } = await sb.from('events').update(toColumns(d)).eq('id', d.id);
    if (error) throw error;
    return d.id;
  }
  const { data, error } = await sb
    .from('events')
    .insert({ ...toColumns(d), host_id: uid(), status: 'draft' })
    .select('id')
    .single();
  if (error) throw error;
  return String((data as Row).id);
}

export async function publish(d: EventDraft): Promise<EventRecord> {
  const id = await saveDraft(d);
  const sb = getSupabase();
  const { data, error } = await sb.from('events').update({ status: 'published' }).eq('id', id).select('*').single();
  if (error) throw error;
  return fromRow(data as Row);
}

export async function listHosted(): Promise<EventRecord[]> {
  const { data, error } = await getSupabase()
    .from('events')
    .select('*')
    .eq('host_id', uid())
    .order('starts_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((r) => fromRow(r as Row));
}

export async function getEvent(id: string): Promise<EventRecord | null> {
  const { data, error } = await getSupabase().rpc('event_by_id', { p_id: id });
  if (error) throw error;
  const row = (data as Row[] | null)?.[0];
  return row ? fromRow(row) : null;
}

export async function listUpdates(eventId: string): Promise<EventUpdate[]> {
  const { data, error } = await getSupabase()
    .from('event_updates')
    .select('id, kind, body, created_at')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => {
    const x = r as Row;
    return { id: String(x.id), kind: x.kind === 'system' ? 'system' : 'host', body: String(x.body), createdAt: String(x.created_at) };
  });
}

export async function listAttendees(eventId: string): Promise<Attendee[]> {
  const sb = getSupabase();
  const { data, error } = await sb.from('event_attendees').select('user_id, status, role').eq('event_id', eventId);
  if (error) throw error;
  const rows = (data ?? []) as Row[];
  const ids = rows.map((r) => String(r.user_id));
  const names = new Map<string, string | null>();
  if (ids.length) {
    const { data: profs } = await sb.from('public_profiles').select('id, display_name').in('id', ids);
    for (const p of (profs ?? []) as Row[]) names.set(String(p.id), str(p.display_name));
  }
  return rows.map((r) => ({ userId: String(r.user_id), status: String(r.status), role: String(r.role), displayName: names.get(String(r.user_id)) ?? null }));
}

/** Notifies going/maybe attendees about these updates. Never throws: the update itself is already saved. */
async function notify(eventId: string, updateIds: string[]): Promise<boolean> {
  if (updateIds.length === 0) return true;
  try {
    const { error } = await getSupabase().functions.invoke('push-fanout', { body: { kind: 'event_update', eventId, updateIds } });
    return !error;
  } catch {
    return false;
  }
}

export async function postUpdate(eventId: string, body: string, kind: 'host' | 'system' = 'host'): Promise<{ notified: boolean }> {
  const { data, error } = await getSupabase()
    .from('event_updates')
    .insert({ event_id: eventId, author_id: uid(), body: body.trim(), kind })
    .select('id')
    .single();
  if (error) throw error;
  return { notified: await notify(eventId, [String((data as Row).id)]) };
}

/** Saves edits to a published ride; time/meeting point/route changes become system updates that notify riders. */
export async function savePublishedEdit(before: EventRecord, after: EventDraft): Promise<{ notes: string[]; notified: boolean }> {
  const sb = getSupabase();
  const { error } = await sb.from('events').update(toColumns(after)).eq('id', before.id);
  if (error) throw error;
  const notes = diffForNotify(toDraft(before), after).map(noteText);
  if (notes.length === 0) return { notes, notified: true };
  const { data, error: insErr } = await sb
    .from('event_updates')
    .insert(notes.map((body) => ({ event_id: before.id, author_id: uid(), body, kind: 'system' })))
    .select('id');
  if (insErr) throw insErr;
  return { notes, notified: await notify(before.id, ((data ?? []) as Row[]).map((r) => String(r.id))) };
}

export async function cancelRide(eventId: string, reason: string): Promise<{ notified: boolean }> {
  const sb = getSupabase();
  const { error } = await sb.from('events').update({ status: 'cancelled', cancel_reason: reason.trim() || null }).eq('id', eventId);
  if (error) throw error;
  return postUpdate(eventId, reason.trim() ? `Ride cancelled: ${reason.trim()}` : 'Ride cancelled', 'system');
}

/** Starting a ride goes through `startRide` in lobby.ts (it enforces the start window). */
export async function endEvent(eventId: string): Promise<void> {
  const { error } = await getSupabase().from('events').update({ status: 'ended' }).eq('id', eventId);
  if (error) throw error;
}

/** Uploads a cover photo to covers/<uid>/<random>.jpg and returns its storage path. */
export async function uploadCover(localUri: string, name: string): Promise<string> {
  const { File } = await import('expo-file-system');
  const buffer = await new File(localUri).arrayBuffer();
  const path = `${uid()}/${name}.jpg`;
  const { error } = await getSupabase().storage.from('covers').upload(path, buffer, { upsert: true, contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}

export const coverUrl = (path: string) => getSupabase().storage.from('covers').getPublicUrl(path).data.publicUrl;

/** Link shared to WhatsApp etc. (F4.2): the live site's /r/<code> page when deployed, else dom://r/<code>. */
export { shareUrl as shareLink } from './share';

export async function getEventByCode(code: string): Promise<EventRecord | null> {
  const { data, error } = await getSupabase().rpc('event_by_code', { p_code: code });
  if (error) throw error;
  const row = (data as Row[] | null)?.[0];
  return row ? fromRow(row) : null;
}
