/**
 * Ride-day lobby (F4.3). The server owns every rule (check-in distance/window/QR, one Lead + one Sweep, start time);
 * this file groups the list, explains refusals and calls those functions.
 */
import { getSupabase } from '@/lib/supabase';
import type { EventRecord } from './types';

export type RideRole = 'rider' | 'lead' | 'sweep' | 'marshal';

export type LobbyRider = {
  userId: string;
  displayName: string | null;
  role: RideRole;
  checkedInAt: string | null;
  onTheWayEta: string | null;
};

export const LOBBY_OPENS_MIN = 60;
export const START_EARLY_MIN = 15;
const MAX_HOURS_AFTER_START = 12;

export function lobbyOpen(e: Pick<EventRecord, 'status' | 'startsAt'>, now = Date.now()): boolean {
  if (e.status !== 'published' && e.status !== 'live') return false;
  const start = Date.parse(e.startsAt);
  return now >= start - LOBBY_OPENS_MIN * 60_000 && (e.status === 'live' || now <= start + MAX_HOURS_AFTER_START * 3_600_000);
}

export const canStartNow = (e: Pick<EventRecord, 'startsAt'>, now = Date.now()) => now >= Date.parse(e.startsAt) - START_EARLY_MIN * 60_000;

export type LobbySections = { here: LobbyRider[]; onTheWay: LobbyRider[]; missing: LobbyRider[] };

export function lobbySections(riders: LobbyRider[]): LobbySections {
  const out: LobbySections = { here: [], onTheWay: [], missing: [] };
  for (const r of riders) {
    if (r.checkedInAt) out.here.push(r);
    else if (r.onTheWayEta) out.onTheWay.push(r);
    else out.missing.push(r);
  }
  const rank: Record<RideRole, number> = { lead: 0, sweep: 1, marshal: 2, rider: 3 };
  const sort = (list: LobbyRider[]) => list.sort((a, b) => rank[a.role] - rank[b.role] || (a.displayName ?? '').localeCompare(b.displayName ?? ''));
  sort(out.here);
  sort(out.missing);
  out.onTheWay.sort((a, b) => Date.parse(a.onTheWayEta!) - Date.parse(b.onTheWayEta!));
  return out;
}

/** Everyone not yet here (on the way or not checked in), by name, for the "Start anyway?" question. */
export function notHereNames(riders: LobbyRider[], fallback: string): string[] {
  return riders.filter((r) => !r.checkedInAt).map((r) => r.displayName ?? fallback);
}

/** Rough ride-in estimate: road distance ≈ 1.3 × straight line, 25 km/h city average. Shown as "about". */
export const estimateEtaMin = (straightLineM: number) => Math.min(600, Math.max(1, Math.ceil(((straightLineM * 1.3) / 25_000) * 60)));

export const minutesUntil = (iso: string, now = Date.now()) => Math.max(0, Math.round((Date.parse(iso) - now) / 60_000));

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : null);

export async function fetchLobby(eventId: string): Promise<LobbyRider[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('event_attendees')
    .select('user_id, role, checked_in_at, on_the_way_eta')
    .eq('event_id', eventId)
    .in('status', ['going', 'maybe']);
  if (error) throw error;
  const rows = (data ?? []) as Row[];
  const names = new Map<string, string | null>();
  if (rows.length) {
    const { data: profs } = await sb.from('public_profiles').select('id, display_name').in('id', rows.map((r) => String(r.user_id)));
    for (const p of (profs ?? []) as Row[]) names.set(String(p.id), str(p.display_name));
  }
  return rows.map((r) => ({
    userId: String(r.user_id),
    displayName: names.get(String(r.user_id)) ?? null,
    role: (str(r.role) ?? 'rider') as RideRole,
    checkedInAt: str(r.checked_in_at),
    onTheWayEta: str(r.on_the_way_eta),
  }));
}

async function call(fn: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await getSupabase().rpc(fn, args);
  if (error) throw error;
  return data;
}

export type CheckInProof = { method: 'geofence'; lat: number; lng: number } | { method: 'qr'; token: string } | { method: 'manual'; userId: string };

export async function checkIn(eventId: string, proof: CheckInProof): Promise<void> {
  await call('check_in', {
    p_event: eventId,
    p_method: proof.method,
    p_token: proof.method === 'qr' ? proof.token : null,
    p_lat: proof.method === 'geofence' ? proof.lat : null,
    p_lng: proof.method === 'geofence' ? proof.lng : null,
    p_user: proof.method === 'manual' ? proof.userId : null,
  });
}

export const setOnTheWay = async (eventId: string, etaMin: number | null) => void (await call('set_on_the_way', { p_event: eventId, p_eta_minutes: etaMin }));

export const setRideRole = async (eventId: string, userId: string, role: RideRole) => void (await call('set_ride_role', { p_event: eventId, p_user: userId, p_role: role }));

/** Notifications are best-effort: the change itself is already saved. */
const notify = (body: Record<string, unknown>) => void getSupabase().functions.invoke('push-fanout', { body }).catch(() => {});

export async function removeRider(eventId: string, userId: string): Promise<void> {
  const promoted = await call('remove_rider', { p_event: eventId, p_user: userId });
  if (Array.isArray(promoted) && promoted.length) notify({ kind: 'rsvp_promoted', eventId, userIds: promoted });
}

export async function startRide(eventId: string): Promise<void> {
  await call('start_ride', { p_event: eventId });
  notify({ kind: 'ride_started', eventId });
}

export async function fetchQrToken(eventId: string): Promise<{ token: string; expiresAt: string }> {
  const data = (await call('checkin_qr_token', { p_event: eventId })) as Row[] | null;
  const r = data?.[0];
  if (!r) throw new Error('no_token');
  return { token: String(r.token), expiresAt: String(r.expires_at) };
}

export type LobbyError = 'tooFar' | 'closed' | 'codeExpired' | 'badCode' | 'notAttending' | 'tooEarly' | 'offline' | 'generic';

export function classifyLobbyError(e: unknown): LobbyError {
  const m = String((e as { message?: string })?.message ?? e ?? '');
  if (m.includes('TOO_FAR') || m.includes('NO_LOCATION')) return 'tooFar';
  if (m.includes('CHECKIN_CLOSED') || m.includes('EVENT_CLOSED')) return 'closed';
  if (m.includes('CODE_EXPIRED')) return 'codeExpired';
  if (m.includes('BAD_CODE')) return 'badCode';
  if (m.includes('NOT_ATTENDING')) return 'notAttending';
  if (m.includes('START_TOO_EARLY')) return 'tooEarly';
  if (/network|fetch|timeout|offline/i.test(m)) return 'offline';
  return 'generic';
}
