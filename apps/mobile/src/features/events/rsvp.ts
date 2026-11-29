/**
 * RSVP (F4.2). The server decides the outcome (capacity → waitlist, approval → pending) through the `rsvp` RPC, so a
 * rider always sees what really happened. Offline taps are queued and shown honestly: "Saved on phone · sends when
 * online", never "You're going".
 */
import { isOnline } from '@/lib/netinfo';
import { queue, registerQueueHandler } from '@/lib/queue';
import { getSupabase } from '@/lib/supabase';
import { cancelReminders, scheduleReminders } from './reminders';
import type { EventRecord } from './types';

export type RsvpChoice = 'going' | 'maybe' | 'leave';
export type RsvpStatus = 'none' | 'going' | 'maybe' | 'pending' | 'waitlist' | 'declined' | 'left' | 'host';

export type RsvpStats = {
  going: number;
  maybe: number;
  waitlist: number;
  pending: number;
  myStatus: RsvpStatus;
  myWaitlistPosition: number | null;
  myDeclineReason: string | null;
};

export type RsvpResult = { status: RsvpStatus; waitlistPosition: number | null; queued: boolean };

/** What the sticky RSVP bar says and offers, in words (N1: state is never colour only). */
export type RsvpBarModel = {
  /** i18n key under events.rsvpBar.* */
  stateKey: 'none' | 'going' | 'maybe' | 'pending' | 'waitlist' | 'declined' | 'full' | 'closed' | 'host' | 'queued';
  params?: Record<string, string | number>;
  primary: RsvpChoice | null;
  secondary: RsvpChoice | null;
};

export function rsvpBar(e: Pick<EventRecord, 'status' | 'capacity' | 'approvalRequired'>, s: RsvpStats, queued: boolean): RsvpBarModel {
  if (s.myStatus === 'host') return { stateKey: 'host', primary: null, secondary: null };
  if (queued) return { stateKey: 'queued', primary: null, secondary: null };
  if (e.status !== 'published' && e.status !== 'live') return { stateKey: 'closed', primary: null, secondary: null };
  switch (s.myStatus) {
    case 'going':
      return { stateKey: 'going', primary: 'maybe', secondary: 'leave' };
    case 'maybe':
      return { stateKey: 'maybe', primary: 'going', secondary: 'leave' };
    case 'pending':
      return { stateKey: 'pending', primary: null, secondary: 'leave' };
    case 'waitlist':
      return { stateKey: 'waitlist', params: { n: s.myWaitlistPosition ?? 1 }, primary: null, secondary: 'leave' };
    case 'declined':
      return { stateKey: 'declined', params: { reason: s.myDeclineReason ?? '' }, primary: null, secondary: null };
    default: {
      const full = e.capacity !== null && s.going >= e.capacity && !e.approvalRequired;
      return { stateKey: full ? 'full' : 'none', primary: 'going', secondary: 'maybe' };
    }
  }
}

type Row = Record<string, unknown>;

export async function fetchStats(eventId: string, hostId: string, myId: string | null): Promise<RsvpStats> {
  const { data, error } = await getSupabase().rpc('event_stats', { p_event: eventId });
  if (error) throw error;
  const r = ((data as Row[] | null)?.[0] ?? {}) as Row;
  return {
    going: Number(r.going ?? 0),
    maybe: Number(r.maybe ?? 0),
    waitlist: Number(r.waitlist ?? 0),
    pending: Number(r.pending ?? 0),
    myStatus: myId && myId === hostId ? 'host' : ((r.my_status as RsvpStatus | null) ?? 'none'),
    myWaitlistPosition: typeof r.my_waitlist_position === 'number' && r.my_waitlist_position > 0 ? r.my_waitlist_position : null,
    myDeclineReason: typeof r.my_decline_reason === 'string' ? r.my_decline_reason : null,
  };
}

type RsvpPayload = { eventId: string; choice: RsvpChoice; title: string; startsAt: string };

/** Calls the server and does the follow-ups (notify promoted riders / the host, reminders). */
async function sendRsvp(p: RsvpPayload): Promise<RsvpResult> {
  const sb = getSupabase();
  const { data, error } = await sb.rpc('rsvp', { p_event: p.eventId, p_choice: p.choice });
  if (error) throw error;
  const r = ((data as Row[] | null)?.[0] ?? {}) as Row;
  const status = String(r.status ?? 'none') as RsvpStatus;
  const promoted = Array.isArray(r.promoted) ? (r.promoted as string[]) : [];
  // notifications are best-effort: the RSVP itself is already saved
  if (promoted.length) void sb.functions.invoke('push-fanout', { body: { kind: 'rsvp_promoted', eventId: p.eventId, userIds: promoted } }).catch(() => {});
  if (status === 'pending') void sb.functions.invoke('push-fanout', { body: { kind: 'rsvp_request', eventId: p.eventId } }).catch(() => {});
  if (status === 'going' || status === 'maybe') await scheduleReminders(p.eventId, p.title, p.startsAt).catch(() => {});
  else await cancelReminders(p.eventId).catch(() => {});
  return { status, waitlistPosition: typeof r.waitlist_position === 'number' ? r.waitlist_position : null, queued: false };
}

registerQueueHandler('rsvp.set', async (item) => {
  await sendRsvp(item.payload as RsvpPayload);
});

/** Online → immediate server answer. Offline → queued; the caller shows "Saved on phone". */
export async function setRsvp(event: Pick<EventRecord, 'id' | 'title' | 'startsAt'>, choice: RsvpChoice, online: () => boolean = isOnline): Promise<RsvpResult> {
  const payload: RsvpPayload = { eventId: event.id, choice, title: event.title, startsAt: event.startsAt };
  if (!online()) {
    queue.enqueue('rsvp.set', payload);
    return { status: 'none', waitlistPosition: null, queued: true };
  }
  return sendRsvp(payload);
}

/** Host approves/declines a pending rider and the rider is told the outcome. */
export async function decide(eventId: string, userId: string, approve: boolean, reason?: string): Promise<string> {
  const sb = getSupabase();
  const { data, error } = await sb.rpc('host_decide', { p_event: eventId, p_user: userId, p_approve: approve, p_reason: reason ?? null });
  if (error) throw error;
  void sb.functions.invoke('push-fanout', { body: { kind: 'rsvp_decision', eventId, userIds: [userId] } }).catch(() => {});
  return String(data);
}

export function classifyRsvpError(e: unknown): 'declined' | 'closed' | 'hostCannot' | 'offline' | 'generic' {
  const m = String((e as { message?: string })?.message ?? e ?? '');
  if (m.includes('DECLINED')) return 'declined';
  if (m.includes('EVENT_CLOSED') || m.includes('EVENT_NOT_FOUND')) return 'closed';
  if (m.includes('HOST_CANNOT_RSVP')) return 'hostCannot';
  if (/network|fetch|timeout/i.test(m)) return 'offline';
  return 'generic';
}
