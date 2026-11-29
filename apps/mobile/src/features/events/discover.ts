/** Discovery + "My rides" queries (F4.2). */
import { getSupabase } from '@/lib/supabase';
import { fromRow } from './api';
import type { BikeClass, EventRecord, Pace } from './types';

export type DiscoverFilters = {
  near: { lat: number; lng: number } | null;
  radiusKm: number;
  thisWeekend: boolean;
  pace: Pace | null;
  /** classes the rider's bike can join (e.g. a 125cc bike → any, 70cc, 125cc) */
  bikeClasses: BikeClass[] | null;
  query: string;
};

export type DiscoverItem = { event: EventRecord; distanceM: number | null; going: number };
export type MyRide = { event: EventRecord; myStatus: string; myRole: string; going: number };

/** Friday 00:00 → Sunday 23:59 of this week (or the coming one when it's already Monday–Thursday). */
export function weekendWindow(now = new Date()): { from: Date; to: Date } {
  const d = new Date(now);
  const day = d.getDay(); // 0 Sun … 6 Sat
  const toFriday = day === 0 ? -2 : day === 6 ? -1 : 5 - day;
  const from = new Date(d.getFullYear(), d.getMonth(), d.getDate() + toFriday, 0, 0, 0, 0);
  const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 2, 23, 59, 59, 999);
  return { from: from < now ? now : from, to };
}

/** Which ride classes a bike of this engine size may join. Unknown bike → all. */
export function classesForCc(cc: number | null): BikeClass[] | null {
  if (!cc) return null;
  const out: BikeClass[] = ['any', '70cc'];
  if (cc >= 125) out.push('125cc');
  if (cc >= 150) out.push('150cc');
  if (cc >= 400) out.push('big');
  return out;
}

export async function discover(f: DiscoverFilters, now = new Date()): Promise<DiscoverItem[]> {
  const window = f.thisWeekend ? weekendWindow(now) : { from: now, to: new Date(now.getTime() + 60 * 86_400_000) };
  const { data, error } = await getSupabase().rpc('discover_events', {
    p_lat: f.near?.lat ?? null,
    p_lng: f.near?.lng ?? null,
    p_radius_km: f.radiusKm,
    p_from: window.from.toISOString(),
    p_to: window.to.toISOString(),
    p_pace: f.pace,
    p_bike_classes: f.bikeClasses,
    p_query: f.query.trim() || null,
  });
  if (error) throw error;
  return ((data ?? []) as { event: Record<string, unknown>; distance_m: number | null; going: number }[]).map((r) => ({
    event: fromRow(r.event),
    distanceM: r.distance_m,
    going: r.going,
  }));
}

export async function myRides(): Promise<MyRide[]> {
  const { data, error } = await getSupabase().rpc('my_events');
  if (error) throw error;
  return ((data ?? []) as { event: Record<string, unknown>; my_status: string; my_role: string; going: number }[]).map((r) => ({
    event: fromRow(r.event),
    myStatus: r.my_status,
    myRole: r.my_role,
    going: r.going,
  }));
}

/** Splits my rides into Going (upcoming, incl. pending/waitlist), Hosting (upcoming) and Past. */
export function groupMyRides(items: MyRide[], now = Date.now()) {
  const upcoming = (r: MyRide) => Date.parse(r.event.startsAt) > now - 6 * 3600_000 && r.event.status !== 'ended' && r.event.status !== 'cancelled';
  return {
    hosting: items.filter((r) => r.myRole === 'lead' && upcoming(r)).sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt)),
    going: items.filter((r) => r.myRole !== 'lead' && upcoming(r)).sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt)),
    past: items.filter((r) => !upcoming(r)),
  };
}
