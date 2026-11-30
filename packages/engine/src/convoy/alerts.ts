/**
 * Turns state changes into alerts (F4.5). One alert per change; the same rider is only repeated when the gap grew by
 * 50 % or 5 minutes passed. Each event carries who should hear it and the words (English here; the app translates by
 * `key` + `params`). "Signal lost" never produces a "behind" alert, and nobody hears about a rider whose crash is
 * already being handled by the SOS flow.
 */
import type { ConvoyState, RiderStatus } from './riderState.ts';

export type AlertTarget = 'self' | 'leadSweep';
export type AlertKind = 'behind' | 'ahead' | 'back' | 'signal_lost' | 'stopped';
export type AlertEvent = {
  /** stable id for de-duplication across devices: ride|rider|state */
  key: string;
  riderId: string;
  kind: AlertKind;
  target: AlertTarget;
  priority: 'high' | 'normal' | 'low';
  /** i18n key under convoy.alert.* (self / leadSweep variants are separate keys) */
  textKey: string;
  params: Record<string, string | number>;
  /** English words for tests, logs and a fallback */
  text: string;
};

export const REALERT_MS = 5 * 60_000;
export const REALERT_GROWTH = 1.5;

/** "800 metres" · "1.4 kilometres" · "2 kilometres" (spoken); short form "1.4 km" (captions). */
export function spokenDistance(m: number): string {
  if (m < 1000) return `${Math.max(100, Math.round(m / 100) * 100)} metres`;
  const km = Math.round(m / 100) / 10;
  return `${km} ${km === 1 ? 'kilometre' : 'kilometres'}`;
}
export function shortDistance(m: number): string {
  if (m < 1000) return `${Math.max(100, Math.round(m / 100) * 100)} m`;
  return `${Math.round(m / 100) / 10} km`;
}
const mins = (ms: number) => Math.max(1, Math.round(ms / 60_000));

type Last = { state: ConvoyState; gapM: number; at: number };

export function createAlertDecider(opts: { selfId: string; rideKey?: string; nameOf: (id: string) => string }) {
  const last = new Map<string, Last>();
  const rideKey = opts.rideKey ?? 'ride';

  function decide(now: number, riders: RiderStatus[]): AlertEvent[] {
    const out: AlertEvent[] = [];
    const ev = (r: RiderStatus, kind: AlertKind, target: AlertTarget, priority: AlertEvent['priority'], params: Record<string, string | number>, text: string, state: ConvoyState = r.state) =>
      out.push({ key: `${rideKey}|${r.id}|${state}`, riderId: r.id, kind, target, priority, textKey: `convoy.alert.${kind}.${target}`, params, text });

    for (const r of riders) {
      const prev = last.get(r.id);
      const name = opts.nameOf(r.id);
      const isSelf = r.id === opts.selfId;
      const changed = !prev || prev.state !== r.state;
      const grew = !!prev && prev.state === r.state && (r.state === 'behind' || r.state === 'ahead') && (r.gapM >= prev.gapM * REALERT_GROWTH || now - prev.at >= REALERT_MS);

      if ((r.state === 'behind' || r.state === 'ahead') && (changed || grew)) {
        const dir = r.state;
        if (isSelf) ev(r, dir, 'self', 'high', { distance: spokenDistance(r.gapM), gapM: r.gapM }, dir === 'behind' ? `You're ${spokenDistance(r.gapM)} behind the group.` : `You're ${spokenDistance(r.gapM)} ahead of the group. Ease off or wait at the next stop.`);
        else ev(r, dir, 'leadSweep', 'high', { name, distance: shortDistance(r.gapM), gapM: r.gapM }, dir === 'behind' ? `${name} is ${shortDistance(r.gapM)} behind.` : `${name} is ${shortDistance(r.gapM)} ahead.`);
        last.set(r.id, { state: r.state, gapM: r.gapM, at: now });
      } else if (changed) {
        if (r.state === 'with_pack' && prev && (prev.state === 'behind' || prev.state === 'ahead') && isSelf) {
          ev(r, 'back', 'self', 'low', {}, "You're back with the group.");
        } else if (r.state === 'signal_lost' && !isSelf) {
          ev(r, 'signal_lost', 'leadSweep', 'normal', { name, minutes: mins(r.lastSeenAgoMs) }, `Lost signal from ${name}. Last seen ${mins(r.lastSeenAgoMs)} ${mins(r.lastSeenAgoMs) === 1 ? 'minute' : 'minutes'} ago.`);
        } else if (r.state === 'stopped_offpack' && !isSelf) {
          ev(r, 'stopped', 'leadSweep', 'normal', { name, distance: shortDistance(r.gapM), gapM: r.gapM }, `${name} has been stopped for 2 minutes, ${shortDistance(r.gapM)} away from the group. Check on them?`);
        }
        last.set(r.id, { state: r.state, gapM: r.gapM, at: now });
      }
    }
    for (const id of [...last.keys()]) if (!riders.some((r) => r.id === id)) last.delete(id);
    return out;
  }
  return { decide, reset: () => last.clear() };
}
