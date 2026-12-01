/**
 * Simulated convoy (F1.7 + F4.4–F4.6, dev builds only). Makes the bot riders look, to the rest of the app, like real
 * members of a live group ride, so one phone can exercise the convoy bar, gap alerts, Regroup and quick messages:
 *
 *   • bots appear as sharers with positions in the convoy store (a silent bot's last position freezes and ages, so the
 *     engine reports "Signal lost" exactly as it would for a real rider in a tunnel);
 *   • "Ride as bot N" makes THIS phone play that bot, so commands like fall-behind/crash happen to you;
 *   • bots can send quick messages and pings (arrive like the real thing); what you send is logged as "received by bots".
 *
 * Nothing here touches the server. Only ever required behind an inline `process.env.EXPO_PUBLIC_APP_ENV !== 'prod'`
 * check, so production bundles do not contain it (bundle:check:prod looks for the marker below).
 */
import { create } from 'zustand';
import { makeRoute, type Route } from '@dom/engine/route';
import { ROUTES, type RouteName } from '@dom/engine';
import { initialConvoyState, isSharing, useConvoy, type PingKind } from '@/features/convoy/convoyStore';
import type { MyFix, Roster } from '@/features/convoy/engineBridge';
import type { PhraseId, QuickMsg, QuickTarget } from '@/features/convoy/quickMessages/phrases';
import type { RiderMap } from '@/features/convoy/subscriber';
import { pushBotFix } from './sources/botLocation';
import { getSim, type SimState } from './simStore';

/** marker string for the production-bundle check */
export const SIM_EVENT_ID = 'sim-convoy';
export const SIM_TITLE = 'Simulated ride';
type Bots = SimState['bots'];

export const botUid = (id: number) => `sim:${id}`;
const uidFor = (b: { id: number }, bots: Bots, myId: string) => (b.id === bots.me ? myId : botUid(b.id));

/** Who is who: bot 1 leads, the last bot sweeps; this phone is its bot's role (or a plain rider when it plays none). */
export function simRoster(bots: Bots, myId: string): Roster {
  const last = bots.states.length;
  const role = (id: number) => (id === 1 ? 'lead' : id === last && last > 1 ? 'sweep' : 'rider') as 'lead' | 'sweep' | 'rider';
  const riders = bots.states.map((b) => ({ id: uidFor(b, bots, myId), name: b.id === bots.me ? 'You' : b.name, role: role(b.id) }));
  if (bots.me === null) riders.push({ id: myId, name: 'You', role: 'rider' });
  return { hostId: riders.find((r) => r.role === 'lead')?.id ?? myId, riders };
}

export const simSharers = (bots: Bots, myId: string): string[] => [myId, ...bots.states.filter((b) => b.id !== bots.me).map((b) => botUid(b.id))];

/** Positions as the channel would deliver them. Silent bots keep their last position (it ages). */
export function simRiders(bots: Bots, now: number, prev: RiderMap): RiderMap {
  const out: RiderMap = {};
  for (const b of bots.states) {
    if (b.id === bots.me) continue;
    const uid = botUid(b.id);
    if (b.silent) {
      if (prev[uid]) out[uid] = prev[uid];
      continue;
    }
    out[uid] = { uid, sentAt: now, fixAgeMs: 0, lat: b.lat, lng: b.lng, speed: b.speed, heading: b.heading, acc: 5, battery: Math.max(10, 90 - b.id * 7), receivedAt: now };
  }
  return out;
}

export function simMyFix(bots: Bots, now: number): MyFix | null {
  const me = bots.me === null ? null : bots.states.find((b) => b.id === bots.me);
  return me ? { t: now, lat: me.lat, lng: me.lng, speed: me.speed } : null;
}

export const simRoute = (bots: Bots): Route => makeRoute(ROUTES[bots.route as RouteName] ?? ROUTES['isb-murree']);

// ── what the engine hook reads ──────────────────────────────────────────────
export const currentSimRoster = (myId: string) => simRoster(getSim().bots, myId);
export const currentSimRoute = () => simRoute(getSim().bots);
export const currentSimMyFix = () => simMyFix(getSim().bots, Date.now());

// ── keeping the convoy store in step with the bots ──────────────────────────
let enabled = true;
export const enableSimConvoy = () => {
  enabled = true;
};

/** Called whenever the bots change (once a second). Never touches a real convoy session. */
export function syncSimConvoy(bots: Bots, myId: string | null, now = Date.now()) {
  // the bot this phone plays is its location, whatever the convoy store is doing
  const mine = bots.running && bots.me !== null ? bots.states.find((b) => b.id === bots.me) : null;
  if (mine) pushBotFix({ t: now, lat: mine.lat, lng: mine.lng, speed: mine.speed, heading: mine.heading, acc: 5 });
  const s = useConvoy.getState();
  const real = s.status !== 'off' && s.eventId !== SIM_EVENT_ID;
  if (real) return;
  if (!bots.running || !enabled || !myId) {
    if (s.eventId === SIM_EVENT_ID) useConvoy.setState(initialConvoyState);
    return;
  }
  const first = s.eventId !== SIM_EVENT_ID;
  useConvoy.setState({
    status: 'on',
    eventId: SIM_EVENT_ID,
    eventTitle: SIM_TITLE,
    startedAt: first ? new Date(now).toISOString() : s.startedAt,
    expiresAt: new Date(now + 12 * 3_600_000).toISOString(),
    lastSentAt: now,
    sharers: simSharers(bots, myId),
    riders: simRiders(bots, now, first ? {} : s.riders),
    ended: null,
  });
}

// ── a tiny log of what the bots "received" from this phone ──────────────────
export const useSimLog = create<{ lines: string[] }>(() => ({ lines: [] }));
const log = (line: string) => useSimLog.setState((s) => ({ lines: [line, ...s.lines].slice(0, 6) }));
export const clearSimLog = () => useSimLog.setState({ lines: [] });

const inSim = () => isSharing(useConvoy.getState()) && useConvoy.getState().eventId === SIM_EVENT_ID;
const words = (id: string) => id.replace(/_/g, ' ');

// ── bots talking ────────────────────────────────────────────────────────────
let counter = 0;
export function botSays(id: number, phrase: PhraseId, to: QuickTarget): boolean {
  if (!inSim() || !getSim().bots.states.some((b) => b.id === id && b.id !== getSim().bots.me)) return false;
  const msg: QuickMsg = { uid: botUid(id), id: `sim-${++counter}`, to, phrase, text: null, sentAt: Date.now() };
  useConvoy.setState((s) => ({ quick: { msg, receivedAt: Date.now(), seq: (s.quick?.seq ?? 0) + 1 } }));
  return true;
}

export function botPings(id: number, kind: PingKind): boolean {
  if (!inSim() || !getSim().bots.states.some((b) => b.id === id && b.id !== getSim().bots.me)) return false;
  useConvoy.setState({ ping: { kind, fromId: botUid(id), at: Date.now() } });
  return true;
}

/** The real controller, with the group replaced by the bots while a simulated ride is on. */
export function wrapController<T extends { sendQuick: (m: QuickMsg) => boolean; sendPing: (k: PingKind) => boolean; stopSharing: (r?: 'user' | 'signed_out') => Promise<void> }>(real: T): T {
  const n = () => getSim().bots.states.filter((b) => b.id !== getSim().bots.me).length;
  return {
    ...real,
    sendQuick: (m: QuickMsg) => {
      if (!inSim()) return real.sendQuick(m);
      log(m.retract ? 'Bots: message taken back' : `Bots received “${m.phrase ? words(m.phrase) : m.text}” ${m.to === 'lead' ? 'for the Lead' : `(${n()} bots)`}`);
      return true;
    },
    sendPing: (k: PingKind) => {
      if (!inSim()) return real.sendPing(k);
      log(`Bots received: ${words(k)}`);
      return true;
    },
    stopSharing: async (r?: 'user' | 'signed_out') => {
      if (!inSim()) return real.stopSharing(r);
      enabled = false; // "Stop sharing" is respected until the bots are started again
      useConvoy.setState(initialConvoyState);
    },
  };
}
