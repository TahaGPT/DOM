/**
 * Live-location SOS publisher (F3.5):
 *   - Broadcasts `{ lat, lng, acc, battery, ts }` on `live:{token}` every 10 s when moving
 *     (>= 5 km/h) or every 30 s when stationary.
 *   - Upserts `live_tracks` (`last_lat`, `last_lng`, `last_battery`, `last_seen_at`) every 60 s
 *     so initial page loads have a position immediately.
 *   - Stops cleanly when `stop()` is called (on "I'm safe" / resolve).
 */
import * as Battery from 'expo-battery';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';

export const MOVING_INTERVAL_MS = 10_000;
export const STATIONARY_INTERVAL_MS = 30_000;
/** The live page polls the DB row, so keep it fresh (was 60 s). */
export const DB_UPSERT_INTERVAL_MS = 20_000;

export type LivePoint = {
  lat: number;
  lng: number;
  acc: number | null;
  speedKmh: number;
};

export type LivePayload = {
  lat: number;
  lng: number;
  acc: number | null;
  battery: number | null;
  ts: number;
};

export type LivePublisherDeps = {
  now: () => number;
  getPoint: () => LivePoint | null;
  getBatteryPct: () => Promise<number | null>;
  broadcast: (channel: string, payload: LivePayload) => Promise<void>;
  upsertLastLocation: (token: string, payload: LivePayload) => Promise<void>;
  /** Releases resources (the Realtime channel) when publishing stops. */
  dispose?: () => void;
};

export function createDefaultLivePublisherDeps(
  getPoint: () => LivePoint | null,
): LivePublisherDeps {
  let ch: ReturnType<ReturnType<typeof getSupabase>['channel']> | null = null;
  let chName: string | null = null;
  return {
    now: () => Date.now(),
    getPoint,
    async getBatteryPct() {
      try {
        const level = await Battery.getBatteryLevelAsync();
        return level >= 0 ? Math.round(level * 100) : null;
      } catch {
        return null;
      }
    },
    // One channel per publisher (before: a new channel object every tick, i.e. ~720 leaked channels per 2 h SOS).
    async broadcast(channel, payload) {
      if (!isSupabaseConfigured()) return;
      const sb = getSupabase();
      if (!ch || chName !== channel) {
        if (ch) void sb.removeChannel(ch);
        ch = sb.channel(channel);
        chName = channel;
      }
      await ch.send({ type: 'broadcast', event: 'location', payload }).catch(() => {});
    },
    dispose() {
      if (ch && isSupabaseConfigured()) void getSupabase().removeChannel(ch);
      ch = null;
      chName = null;
    },
    async upsertLastLocation(token, payload) {
      if (!isSupabaseConfigured()) return;
      const sb = getSupabase();
      await sb
        .from('live_tracks')
        .update({
          last_lat: payload.lat,
          last_lng: payload.lng,
          last_battery: payload.battery,
          last_seen_at: new Date(payload.ts).toISOString(),
        })
        .eq('token', token);
    },
  };
}

export function intervalForSpeed(speedKmh: number): number {
  return speedKmh >= 5 ? MOVING_INTERVAL_MS : STATIONARY_INTERVAL_MS;
}

export function startLivePublisher(
  token: string,
  deps: LivePublisherDeps,
): { stop: () => void; tickNow: () => Promise<void> } {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastDbUpsertMs = -Infinity;
  const channel = `live:${token}`;

  const scheduleNext = (delayMs: number) => {
    if (stopped) return;
    timer = setTimeout(() => {
      void runTick();
    }, delayMs);
  };

  const runTick = async () => {
    if (stopped) return;
    const pt = deps.getPoint();
    if (pt) {
      const ts = deps.now();
      const battery = await deps.getBatteryPct();
      const payload: LivePayload = {
        lat: pt.lat,
        lng: pt.lng,
        acc: pt.acc,
        battery,
        ts,
      };
      // A network error must never stop the loop: the next tick simply tries again.
      await deps.broadcast(channel, payload).catch(() => {});
      if (ts - lastDbUpsertMs >= DB_UPSERT_INTERVAL_MS) {
        try {
          await deps.upsertLastLocation(token, payload);
          lastDbUpsertMs = ts;
        } catch {
          // retried on the next tick
        }
      }
      scheduleNext(intervalForSpeed(pt.speedKmh));
    } else {
      scheduleNext(STATIONARY_INTERVAL_MS);
    }
  };

  // Start adaptive loop immediately
  void runTick();

  return {
    tickNow: runTick,
    stop() {
      stopped = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      deps.dispose?.();
    },
  };
}

