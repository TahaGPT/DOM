/**
 * Per-rider convoy state with hysteresis (F4.5). Pure: the caller passes the clock and the current readings.
 *
 *   with_pack ──gap ≥ T for 20 s──▶ behind / ahead ──gap < 0.6·T──▶ with_pack
 *   any ──no fresh position for 60 s──▶ signal_lost   (never "behind": a tunnel is not a straggler)
 *   off-pack and not moving for 2 min ──▶ stopped_offpack
 *   known incident ──▶ incident (wins over everything: the SOS flow owns that rider)
 */
import { findPack } from './pack.ts';
import { exitThreshold, gapThreshold, SUSTAIN_MS } from './threshold.ts';

export type ConvoyState = 'with_pack' | 'behind' | 'ahead' | 'signal_lost' | 'stopped_offpack' | 'incident';

export const STALE_MS = 60_000;
export const STOPPED_MS = 120_000;
const STILL_MPS = 1;

export type RiderReading = {
  id: string;
  /** metres along the route; null when the rider cannot be placed (off route, or no position yet) */
  s: number | null;
  /** m/s */
  speed: number;
  /** how old the position is right now (receive age + the age of the GPS fix when it was sent) */
  ageMs: number;
};

export type RiderStatus = {
  id: string;
  state: ConvoyState;
  /** metres behind (+) the pack's back or ahead (+) of its front; 0 inside the pack */
  gapM: number;
  /** when this state began */
  since: number;
  lastSeenAgoMs: number;
  /** along-route position when last placed */
  s: number | null;
};

type Memory = { state: ConvoyState; since: number; candidate: { kind: 'behind' | 'ahead'; since: number } | null; stillSince: number | null; s: number | null };

export type ConvoyTrackerOptions = { leadId?: () => string | null; incidents?: () => ReadonlySet<string> };

export function createConvoyTracker(opts: ConvoyTrackerOptions = {}) {
  const mem = new Map<string, Memory>();

  function update(now: number, readings: RiderReading[]): { riders: RiderStatus[]; packSpeedMps: number; thresholdM: number; pack: { ids: string[]; minS: number; maxS: number } | null } {
    const incidents = opts.incidents?.() ?? new Set<string>();
    const fresh = readings.filter((r) => r.ageMs <= STALE_MS && r.s !== null);
    const pack = findPack(fresh.map((r) => ({ id: r.id, s: r.s! })), opts.leadId?.() ?? null);
    const inPack = readings.filter((r) => pack?.ids.includes(r.id));
    const speeds = inPack.map((r) => r.speed).filter((v) => v >= 0).sort((a, b) => a - b);
    const packSpeedMps = speeds.length ? speeds[Math.floor(speeds.length / 2)]! : 0;
    const T = gapThreshold(packSpeedMps);
    const exit = exitThreshold(packSpeedMps);

    const riders = readings.map((r): RiderStatus => {
      const m = mem.get(r.id) ?? { state: 'with_pack' as ConvoyState, since: now, candidate: null, stillSince: null, s: null };
      if (r.s !== null) m.s = r.s;
      let gapM = 0;
      if (pack && r.s !== null) gapM = r.s < pack.minS ? pack.minS - r.s : r.s > pack.maxS ? r.s - pack.maxS : 0;
      const dir: 'behind' | 'ahead' | null = pack && r.s !== null && gapM > 0 ? (r.s < pack.minS ? 'behind' : 'ahead') : null;

      let next: ConvoyState = m.state;
      if (incidents.has(r.id)) next = 'incident';
      else if (r.ageMs > STALE_MS || r.s === null) {
        next = 'signal_lost';
        m.candidate = null;
        m.stillSince = null;
      } else {
        // a rider who just came back from signal_lost / incident starts again from the pack
        if (m.state === 'signal_lost' || m.state === 'incident') next = 'with_pack';
        if (r.speed >= 0 && r.speed < STILL_MPS) m.stillSince ??= now;
        else m.stillSince = null;

        if (dir && gapM >= T) {
          if (m.candidate?.kind !== dir) m.candidate = { kind: dir, since: now };
          if (now - m.candidate.since >= SUSTAIN_MS) next = dir;
        } else {
          m.candidate = null;
        }
        if ((next === 'behind' || next === 'ahead') && (!dir || dir !== next || gapM < exit)) next = 'with_pack';
        const offPack = next === 'behind' || next === 'ahead' || (dir !== null && gapM >= exit);
        if (offPack && m.stillSince !== null && now - m.stillSince >= STOPPED_MS) next = 'stopped_offpack';
        else if (next === 'stopped_offpack' && (!offPack || m.stillSince === null)) next = 'with_pack';
      }
      if (next !== m.state) {
        m.state = next;
        m.since = now;
      }
      mem.set(r.id, m);
      return { id: r.id, state: m.state, gapM: Math.round(gapM), since: m.since, lastSeenAgoMs: r.ageMs, s: m.s };
    });
    for (const id of [...mem.keys()]) if (!readings.some((r) => r.id === id)) mem.delete(id);
    return { riders, packSpeedMps, thresholdM: T, pack };
  }

  return { update, reset: () => mem.clear() };
}
export type ConvoyTracker = ReturnType<typeof createConvoyTracker>;
