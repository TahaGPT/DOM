/**
 * Decides when my position goes out (F4.4): every 3 s while moving, every 10 s while stopped. A fix older than 60 s
 * is not re-sent, so when GPS is lost the others see my age grow instead of a fake "live" position.
 */
import { haversineMeters } from '@dom/engine/geo';
import type { GpsFix } from '@dom/engine';
import type { PosMessage } from './protocol';

export const MOVING_INTERVAL_MS = 3_000;
export const STILL_INTERVAL_MS = 10_000;
export const MAX_RESEND_AGE_MS = 60_000;
const MOVING_MPS = 1.5;

export function createPublisher(opts: { uid: string; /** returns false if it could not go out */ send: (m: PosMessage) => boolean; battery: () => number | null; now?: () => number }) {
  const now = opts.now ?? Date.now;
  let latest: { fix: GpsFix; at: number } | null = null;
  let sent: { at: number; lat: number; lng: number } | null = null;
  let stopped = false;

  const isMoving = (fix: GpsFix) => (fix.speed >= 0 ? fix.speed > MOVING_MPS : !!sent && haversineMeters(sent, fix) > 15);

  const maybeSend = () => {
    if (stopped || !latest) return false;
    const t = now();
    const fixAgeMs = t - latest.at;
    if (fixAgeMs > MAX_RESEND_AGE_MS) return false;
    const interval = isMoving(latest.fix) ? MOVING_INTERVAL_MS : STILL_INTERVAL_MS;
    // 200 ms slack: GPS and timers tick at roughly, not exactly, one second
    if (sent && t - sent.at < interval - 200) return false;
    const { fix } = latest;
    const out = opts.send({ uid: opts.uid, sentAt: t, fixAgeMs, lat: fix.lat, lng: fix.lng, speed: fix.speed, heading: fix.heading, acc: fix.acc, battery: opts.battery() });
    // a fix that never left must not delay the next try
    if (!out) return false;
    sent = { at: t, lat: fix.lat, lng: fix.lng };
    return true;
  };

  return {
    /** a GPS fix; `ageMs` > 0 when it was taken before now (the position the phone already had) */
    offer(fix: GpsFix, ageMs = 0) {
      latest = { fix, at: now() - Math.max(0, ageMs) };
      return maybeSend();
    },
    /** called on a timer, because a stopped phone may deliver few fixes */
    tick: maybeSend,
    lastSentAt: () => sent?.at ?? null,
    position: () => latest?.fix ?? null,
    stop() {
      stopped = true;
      latest = null;
    },
  };
}
