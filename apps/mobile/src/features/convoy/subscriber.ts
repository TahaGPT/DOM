/** Other riders' latest positions (F4.4). Memory only: only the newest per rider is kept, nothing is stored. */
import type { PosMessage } from './protocol';

export type RiderPosition = PosMessage & { receivedAt: number };
export type RiderMap = Record<string, RiderPosition>;

export const STALE_AFTER_MS = 30_000;

export function applyPos(riders: RiderMap, msg: PosMessage, now: number): RiderMap {
  const cur = riders[msg.uid];
  if (cur && msg.sentAt <= cur.sentAt) return riders; // late or duplicate
  return { ...riders, [msg.uid]: { ...msg, receivedAt: now } };
}

export const positionAgeMs = (r: RiderPosition, now: number) => now - r.receivedAt + r.fixAgeMs;
export const isStale = (r: RiderPosition, now: number) => positionAgeMs(r, now) > STALE_AFTER_MS;

/** Drops anyone the server no longer lists as sharing (stopped, removed, expired). */
export function keepSharers(riders: RiderMap, sharers: string[]): RiderMap {
  const keep = new Set(sharers);
  const entries = Object.entries(riders).filter(([uid]) => keep.has(uid));
  return entries.length === Object.keys(riders).length ? riders : Object.fromEntries(entries);
}
