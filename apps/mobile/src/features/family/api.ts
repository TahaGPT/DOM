/** Supabase access for Family Beacons (F7.7). Everything goes through checked database functions; nothing is cached on the server's behalf. */
import { getSupabase } from '@/lib/supabase';
import type { BeaconHistoryItem, Destination, NotifyResult, Recipient } from './types';

type Row = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T[]> {
  const { data, error } = await getSupabase().rpc(name, args);
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

export async function startBeacon(dest: Destination | null, recipients: Recipient[], hours: number): Promise<{ id: string; token: string; expiresAt: string }> {
  const [r] = await rpc<Row>('start_beacon', { p_dest_lat: dest?.lat ?? null, p_dest_lng: dest?.lng ?? null, p_dest_label: dest?.label ?? null, p_recipients: recipients, p_hours: hours });
  if (!r) throw new Error('start_failed');
  return { id: String(r.id), token: String(r.token), expiresAt: String(r.expires_at) };
}

export async function stopBeacon(): Promise<void> {
  await rpc('stop_beacon');
}

export async function extendBeacon(hours: number): Promise<string | null> {
  const { data, error } = await getSupabase().rpc('extend_beacon', { p_hours: hours });
  if (error) throw new Error(error.message);
  return typeof data === 'string' ? data : null;
}

/** Marks the beacon arrived. `newly` is true only the first time, so the message goes out once. */
export async function markArrived(): Promise<{ id: string | null; newly: boolean }> {
  const [r] = await rpc<Row>('beacon_arrived');
  return { id: r ? String(r.id) : null, newly: r?.newly === true };
}

/** Reports the position. The answer is whether the beacon is still live on the server (false → stop publishing). */
export async function ping(token: string, fix: { lat: number; lng: number }, battery: number | null, speedKmh: number): Promise<boolean> {
  const { data, error } = await getSupabase().rpc('beacon_ping', { p_token: token, p_lat: fix.lat, p_lng: fix.lng, p_battery: battery ?? 0, p_speed_kmh: speedKmh });
  if (error) throw new Error(error.message);
  return data === true;
}

export async function history(): Promise<BeaconHistoryItem[]> {
  return (await rpc<Row>('my_beacons')).map((r) => ({
    id: String(r.id),
    destLabel: str(r.dest_label),
    names: Array.isArray(r.recipient_names) ? (r.recipient_names as unknown[]).filter((n): n is string => typeof n === 'string') : [],
    startedAt: String(r.starts_at),
    expiresAt: String(r.expires_at),
    arrivedAt: str(r.arrived_at),
    stoppedAt: str(r.stopped_at),
  }));
}

export async function clearHistory(): Promise<void> {
  await rpc('clear_beacon_history');
}

/** Asks the server to send the "reached safely" text to the people the rider chose. */
export async function notifyArrived(): Promise<NotifyResult> {
  const { data, error } = await getSupabase().functions.invoke('beacon-notify', { body: { kind: 'arrived' } });
  if (error) throw new Error(error.message);
  const d = (data ?? {}) as Partial<NotifyResult>;
  return { smsAvailable: d.smsAvailable === true, sent: d.sent ?? 0, failed: d.failed ?? 0, already: d.already, message: d.message, results: d.results };
}
