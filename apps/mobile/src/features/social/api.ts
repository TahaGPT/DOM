/**
 * Supabase access for follows, Revs and blocks (F7.1). Reads and the Rev write go through security-definer functions that
 * check who may see which ride; following and blocking are plain RLS-protected rows. Nothing here is cached on the phone.
 */
import { getSupabase } from '@/lib/supabase';
import type { FeedCursor, LngLat, RideCard, RiderProfile, RiderSummary, SocialEvent } from './types';

type Row = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : 0);

export const PAGE_SIZE = 20;

export function routeFrom(v: unknown): LngLat[] | null {
  if (!Array.isArray(v)) return null;
  const pts = v.filter((p): p is number[] => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p) => [p[0]!, p[1]!] as LngLat);
  return pts.length >= 2 ? pts : null;
}

export function cardFromRow(r: Row): RideCard {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    name: str(r.display_name)?.trim() || 'Rider',
    avatarUrl: str(r.avatar_url),
    startedAt: String(r.started_at),
    title: str(r.title),
    distanceM: num(r.distance_m),
    movingS: num(r.moving_s),
    avgKmh: num(r.avg_kmh),
    elevGainM: num(r.elev_gain_m),
    route: routeFrom(r.route),
    revCount: num(r.rev_count),
    revved: r.revved === true,
    isMine: r.is_mine === true,
  };
}

export function riderFromRow(r: Row): RiderSummary {
  return { id: String(r.id), name: str(r.display_name)?.trim() || 'Rider', avatarUrl: str(r.avatar_url), city: str(r.city), iFollow: r.i_follow === true, sharedRides: num(r.shared_rides) };
}

export function profileFromRow(r: Row): RiderProfile {
  return {
    id: String(r.id),
    name: str(r.display_name)?.trim() || 'Rider',
    avatarUrl: str(r.avatar_url),
    city: str(r.city),
    rideCount: num(r.ride_count),
    lifetimeKm: num(r.lifetime_km),
    followerCount: num(r.follower_count),
    followingCount: num(r.following_count),
    iFollow: r.i_follow === true,
    followsMe: r.follows_me === true,
    blockedByMe: r.blocked_by_me === true,
    isMe: r.is_me === true,
  };
}

export function eventFromRow(r: Row): SocialEvent {
  const base = { at: String(r.at), userId: String(r.user_id), name: str(r.display_name)?.trim() || 'Rider' };
  return r.kind === 'revs'
    ? { kind: 'revs', ...base, activityId: String(r.activity_id), title: str(r.title), others: num(r.others) }
    : { kind: 'follower', ...base };
}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T[]> {
  const { data, error } = await getSupabase().rpc(name, args);
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

/** One page of rides: `following` = the riders you follow; `user` = one rider's page. Newest first. */
export async function fetchRideCards(scope: 'following' | 'user', userId: string | null, cursor: FeedCursor): Promise<{ cards: RideCard[]; next: FeedCursor }> {
  const rows = await rpc<Row>('ride_cards', { p_scope: scope, p_user: userId, p_before: cursor?.before ?? null, p_before_id: cursor?.beforeId ?? null, p_limit: PAGE_SIZE });
  const cards = rows.map(cardFromRow);
  const last = cards[cards.length - 1];
  return { cards, next: cards.length >= PAGE_SIZE && last ? { before: last.startedAt, beforeId: last.id } : null };
}

/** Give or take back a Rev. The server returns the true state and count, which replace the guess on screen. */
export async function setRev(activityId: string, on: boolean): Promise<{ revved: boolean; count: number }> {
  const [row] = await rpc<Row>('set_rev', { p_activity: activityId, p_on: on });
  return { revved: row?.revved === true, count: num(row?.rev_count) };
}

export async function fetchProfile(userId: string): Promise<RiderProfile | null> {
  const [row] = await rpc<Row>('rider_profile', { p_user: userId });
  return row ? profileFromRow(row) : null;
}

export async function findRiders(query: string): Promise<RiderSummary[]> {
  return (await rpc<Row>('find_riders', { p_query: query })).map(riderFromRow);
}

export async function suggestedRiders(): Promise<RiderSummary[]> {
  return (await rpc<Row>('suggested_riders', {})).map((r) => ({ ...riderFromRow(r), iFollow: false }));
}

export async function socialActivity(): Promise<SocialEvent[]> {
  return (await rpc<Row>('social_activity', { p_since: null })).map(eventFromRow);
}

export async function follow(me: string, userId: string): Promise<void> {
  const { error } = await getSupabase().from('follows').insert({ follower_id: me, followee_id: userId });
  // following someone you already follow is a success, not an error
  if (error && error.code !== '23505') throw new Error(error.message);
}

export async function unfollow(me: string, userId: string): Promise<void> {
  const { error } = await getSupabase().from('follows').delete().eq('follower_id', me).eq('followee_id', userId);
  if (error) throw new Error(error.message);
}

export async function block(me: string, userId: string): Promise<void> {
  const { error } = await getSupabase().from('blocks').insert({ blocker_id: me, blocked_id: userId });
  if (error && error.code !== '23505') throw new Error(error.message);
}

export async function unblock(me: string, userId: string): Promise<void> {
  const { error } = await getSupabase().from('blocks').delete().eq('blocker_id', me).eq('blocked_id', userId);
  if (error) throw new Error(error.message);
}
