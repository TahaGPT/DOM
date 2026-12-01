/**
 * Glue between what the phone knows (positions from the channel, roster, my GPS) and the convoy engine (F4.5).
 * Everything here is pure so it can be tested without a phone.
 */
import type { LatLng } from '@dom/engine/geo';
import { makeRoute, type Route } from '@dom/engine/route';
import { buildBreadcrumb, projectOnRoute, type AlertEvent, type ConvoyState, type RiderReading, type RiderStatus } from '@dom/engine/convoy';
import { decodePolyline6 } from '@/features/events/routing';
import type { ConvoyRider, ConvoyViewModel } from '@/features/ridemode/ConvoyBar';
import type { GapAlertScope } from '@/features/voice/settingsStore';
import { positionAgeMs, type RiderMap } from './subscriber';

export type RosterRider = { id: string; name: string; role: 'rider' | 'lead' | 'sweep' | 'marshal' };
export type Roster = { hostId: string; riders: RosterRider[] };

export const routeFromPolyline = (polyline: string | null | undefined): Route | null => {
  if (!polyline) return null;
  const pts = decodePolyline6(polyline);
  return pts.length >= 2 ? makeRoute(pts) : null;
};

/** The planned route when there is one; otherwise the Lead's (or the host's) trail. */
export function pickTrack(planned: Route | null, trail: LatLng[]): Route | null {
  return planned ?? buildBreadcrumb(trail);
}

/** Who leads the trail: the Lead if sharing, else the host, else nobody. */
export function trailOwner(roster: Roster, sharers: string[]): string | null {
  const lead = roster.riders.find((r) => r.role === 'lead' && sharers.includes(r.id));
  if (lead) return lead.id;
  return sharers.includes(roster.hostId) ? roster.hostId : null;
}

export type MyFix = { t: number; lat: number; lng: number; speed: number };

export function buildReadings(args: { now: number; myId: string; mine: MyFix | null; riders: RiderMap; sharers: string[]; track: Route | null; /** the track is a trail that is still growing */ extend?: boolean }): RiderReading[] {
  const { now, myId, mine, riders, sharers, track, extend = false } = args;
  const out: RiderReading[] = [];
  const place = (p: LatLng) => (track ? projectOnRoute(track, p, undefined, extend).s : null);
  if (mine) out.push({ id: myId, s: place(mine), speed: mine.speed >= 0 ? mine.speed : 0, ageMs: Math.max(0, now - mine.t) });
  for (const id of sharers) {
    if (id === myId) continue;
    const p = riders[id];
    if (!p) continue; // sharing but nothing received yet: "waiting", not "lost"
    out.push({ id, s: place(p), speed: p.speed >= 0 ? p.speed : 0, ageMs: positionAgeMs(p, now) });
  }
  return out;
}

export function toViewModel(statuses: RiderStatus[], roster: Roster, myId: string): ConvoyViewModel {
  if (statuses.length < 2) return { mode: 'solo' };
  const me = statuses.find((s) => s.id === myId);
  const riders: ConvoyRider[] = statuses.map((s) => {
    const info = roster.riders.find((r) => r.id === s.id);
    return {
      id: s.id,
      name: info?.name ?? '',
      isYou: s.id === myId,
      isLead: info?.role === 'lead',
      isSweep: info?.role === 'sweep',
      progressM: s.s ?? 0,
      state: s.state,
      gapM: s.gapM,
      behindYouByM: me?.s != null && s.s != null ? Math.max(0, me.s - s.s) : undefined,
    };
  });
  return { mode: 'group', riders, yourId: myId };
}

/** The "Group alerts" setting: Only about me · Only if I'm Lead/Sweep (default) · Everyone's. */
export function shouldSpeak(e: Pick<AlertEvent, 'target' | 'riderId'>, me: { id: string; role: RosterRider['role']; isHost: boolean }, scope: GapAlertScope): boolean {
  if (e.target === 'self') return e.riderId === me.id;
  if (scope === 'everyone') return true;
  if (scope === 'leadSweep') return me.role === 'lead' || me.role === 'sweep' || me.isHost;
  return false;
}

export type FanoutKind = 'behind' | 'ahead' | 'signal_lost' | 'stopped';
const FANOUT_KINDS: string[] = ['behind', 'ahead', 'signal_lost', 'stopped'];

/**
 * Only ONE phone sends push notifications for the group: the Lead's (fallback: the host's, then the Sweep's), so five
 * riders noticing the same straggler don't send five. Alerts about yourself are never pushed by you.
 */
export function isFanoutDevice(roster: Roster, sharers: string[], myId: string): boolean {
  const order = [roster.riders.find((r) => r.role === 'lead')?.id, roster.hostId, roster.riders.find((r) => r.role === 'sweep')?.id];
  const first = order.find((id): id is string => !!id && sharers.includes(id));
  return first === myId;
}
export const wantsFanout = (e: AlertEvent, myId: string) => FANOUT_KINDS.includes(e.kind) && e.riderId !== myId && e.target === 'leadSweep';

/** Distance in words for the rider's language, from metres. */
export function distanceWords(m: number, t: (k: string, o?: Record<string, unknown>) => string): string {
  if (m < 1000) return t('convoy.dist.metres', { n: Math.max(100, Math.round(m / 100) * 100) });
  const km = Math.round(m / 100) / 10;
  // `count` picks "1 kilometre" / "2.4 kilometres"; without it the plural key is not found and the key itself is spoken
  return t('convoy.dist.km', { count: km, n: km });
}

export const STATE_WITH_ICON: Partial<Record<ConvoyState, true>> = { behind: true, ahead: true, signal_lost: true, stopped_offpack: true };

/** "Lead only" messages go to the Lead, or to the host when nobody has been given the Lead role (or the Lead isn't sharing). */
export function leadOrHostId(roster: Roster, sharers: string[]): string | null {
  const lead = roster.riders.find((r) => r.role === 'lead' && sharers.includes(r.id))?.id;
  if (lead) return lead;
  return sharers.includes(roster.hostId) ? roster.hostId : null;
}
