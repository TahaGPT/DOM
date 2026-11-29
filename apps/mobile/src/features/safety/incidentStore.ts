/**
 * Incident lifecycle store (F3.2):
 *   idle → countdown (30 s) → dispatching → dispatched → resolved / cancelled
 *
 * - Ignores double TRIGGER while an incident is active (`countdown | dispatching | dispatched`)
 * - Supports "I'M OK" cancel at any time during countdown (resets CrashDetector)
 * - Supports "Send now" to skip the remaining countdown
 * - Persists incident history in `kv` for offline access in You → Safety
 *
 * Review fixes (2026-11-29):
 *   - The countdown is measured against the clock (triggeredAt), not by counting interval ticks, so a throttled or
 *     paused JS timer (screen locked, app backgrounded) can never stretch the 30 s before help is requested.
 *   - `serverReached` records honestly whether DOM's server got the alert (the native SMS fallback may be all there is).
 *   - "I'm safe" is retried until the server confirms (persisted, also after an app restart), so contacts are never
 *     left believing the rider is still in danger.
 */
import { create } from 'zustand';
import { kv } from '@/lib/kv';
import { onConnectivityChange } from '@/lib/netinfo';
import { secureUuid } from '@/lib/random';
import {
  dispatchIncident,
  resolveIncidentRemote,
  type DispatchDeps,
  type IncidentActionItem,
} from './dispatch';
import type { MessageLanguage } from './messages';

let crashResetter: (() => void) | null = null;
export function registerCrashResetter(fn: () => void) {
  crashResetter = fn;
}

export const COUNTDOWN_SECONDS = 30;
const HISTORY_KEY = 'safety.incidentHistory';

export type IncidentPhase =
  | 'idle'
  | 'countdown'
  | 'dispatching'
  | 'dispatched'
  | 'resolved'
  | 'cancelled';

export type IncidentContext = {
  type: 'crash' | 'manual';
  userId: string;
  riderName: string;
  riderPhone: string;
  language: MessageLanguage;
  eventId?: string | null;
  lat: number | null;
  lng: number | null;
  place?: string | null;
};

export type ActiveIncident = IncidentContext & {
  id: string;
  phase: IncidentPhase;
  secondsRemaining: number;
  triggeredAt: string;
  dispatchedAt: string | null;
  resolvedAt: string | null;
  liveTrackToken: string | null;
  offlineFallbackOpened: boolean;
  /** false when 30 s of retries never reached sos-dispatch (only the phone's own SMS app / dialer were used) */
  serverReached: boolean;
  /** "I'm safe" is waiting to reach the server (offline when tapped) */
  resolvePending?: boolean;
  actions: IncidentActionItem[];
};

export type IncidentHistoryEntry = {
  id: string;
  type: 'crash' | 'manual' | 'assist';
  phase: IncidentPhase;
  triggeredAt: string;
  dispatchedAt: string | null;
  resolvedAt: string | null;
  place: string | null;
};

const makeUuid = secureUuid;

const PENDING_RESOLVE_KEY = 'safety.pendingResolve';

/** Seconds left in the countdown, from the clock. */
export function secondsLeft(triggeredAtIso: string, now = Date.now()): number {
  const elapsed = Math.floor((now - Date.parse(triggeredAtIso)) / 1000);
  return Math.max(0, COUNTDOWN_SECONDS - elapsed);
}

function loadHistory(): IncidentHistoryEntry[] {
  return kv.getJson<IncidentHistoryEntry[]>(HISTORY_KEY, []);
}

function saveHistory(items: IncidentHistoryEntry[]) {
  kv.setJson(HISTORY_KEY, items.slice(0, 30));
}

let countdownTimer: ReturnType<typeof setInterval> | null = null;

function clearTimer() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

export type IncidentStore = {
  active: ActiveIncident | null;
  history: IncidentHistoryEntry[];
  startCountdown: (ctx: IncidentContext, dispatchDeps?: DispatchDeps) => string | null;
  dispatchNow: (ctx: IncidentContext, dispatchDeps?: DispatchDeps) => Promise<string | null>;
  recordAssistIncident: (helpType: string, place?: string | null) => void;
  tickCountdown: () => void;
  cancelCountdown: () => void;
  sendNow: (dispatchDeps?: DispatchDeps) => Promise<void>;
  dispatchActive: (dispatchDeps?: DispatchDeps) => Promise<void>;
  markSafe: () => Promise<void>;
  setActions: (actions: IncidentActionItem[]) => void;
  resetForTests: () => void;
};

export const useIncidentStore = create<IncidentStore>((set, get) => ({
  active: null,
  history: loadHistory(),

  startCountdown(ctx, dispatchDeps) {
    const cur = get().active;
    if (
      cur &&
      (cur.phase === 'countdown' || cur.phase === 'dispatching' || cur.phase === 'dispatched')
    ) {
      return null;
    }

    clearTimer();
    const id = makeUuid();
    const triggeredAt = new Date().toISOString();
    const incident: ActiveIncident = {
      ...ctx,
      id,
      phase: 'countdown',
      secondsRemaining: COUNTDOWN_SECONDS,
      triggeredAt,
      dispatchedAt: null,
      resolvedAt: null,
      liveTrackToken: null,
      offlineFallbackOpened: false,
      serverReached: false,
      actions: [],
    };

    set({ active: incident });

    countdownTimer = setInterval(() => {
      const state = get();
      if (!state.active || state.active.id !== id || state.active.phase !== 'countdown') {
        clearTimer();
        return;
      }
      const left = secondsLeft(state.active.triggeredAt);
      if (left <= 0) {
        clearTimer();
        void state.dispatchActive(dispatchDeps);
      } else if (left !== state.active.secondsRemaining) {
        set({ active: { ...state.active, secondsRemaining: left } });
      }
    }, 250);

    return id;
  },

  async dispatchNow(ctx, dispatchDeps) {
    const cur = get().active;
    if (
      cur &&
      (cur.phase === 'countdown' || cur.phase === 'dispatching' || cur.phase === 'dispatched')
    ) {
      return null;
    }

    clearTimer();
    const id = makeUuid();
    const triggeredAt = new Date().toISOString();
    const incident: ActiveIncident = {
      ...ctx,
      id,
      phase: 'dispatching',
      secondsRemaining: 0,
      triggeredAt,
      dispatchedAt: null,
      resolvedAt: null,
      liveTrackToken: null,
      offlineFallbackOpened: false,
      serverReached: false,
      actions: [],
    };
    set({ active: incident });
    await get().dispatchActive(dispatchDeps);
    return id;
  },

  recordAssistIncident(helpType, place = null) {
    const nowIso = new Date().toISOString();
    const entry: IncidentHistoryEntry = {
      id: makeUuid(),
      type: 'assist',
      phase: 'resolved',
      triggeredAt: nowIso,
      dispatchedAt: null,
      resolvedAt: nowIso,
      place: place ? `${helpType} · ${place}` : helpType,
    };
    const nextHistory = [entry, ...get().history];
    saveHistory(nextHistory);
    set({ history: nextHistory });
  },

  tickCountdown() {
    const cur = get().active;
    if (!cur || cur.phase !== 'countdown') return;
    set({ active: { ...cur, secondsRemaining: Math.max(0, cur.secondsRemaining - 1) } });
  },

  cancelCountdown() {
    clearTimer();
    const cur = get().active;
    if (!cur || cur.phase !== 'countdown') return;
    const cancelled: ActiveIncident = { ...cur, phase: 'cancelled', secondsRemaining: 0 };
    const entry: IncidentHistoryEntry = {
      id: cur.id,
      type: cur.type,
      phase: 'cancelled',
      triggeredAt: cur.triggeredAt,
      dispatchedAt: null,
      resolvedAt: null,
      place: cur.place ?? null,
    };
    const nextHistory = [entry, ...get().history.filter((h) => h.id !== cur.id)];
    saveHistory(nextHistory);
    set({ active: cancelled, history: nextHistory });
    crashResetter?.();
  },

  async sendNow(dispatchDeps) {
    clearTimer();
    await get().dispatchActive(dispatchDeps);
  },

  async dispatchActive(dispatchDeps) {
    clearTimer();
    const cur = get().active;
    if (!cur || (cur.phase !== 'countdown' && cur.phase !== 'dispatching')) return;

    set({ active: { ...cur, phase: 'dispatching', secondsRemaining: 0 } });

    const deps = dispatchDeps;
    const res = await dispatchIncident(
      {
        incidentId: cur.id,
        type: cur.type,
        userId: cur.userId,
        riderName: cur.riderName,
        riderPhone: cur.riderPhone,
        language: cur.language,
        eventId: cur.eventId,
        lat: cur.lat,
        lng: cur.lng,
        place: cur.place,
      },
      deps,
    );

    const latest = get().active;
    if (!latest || latest.id !== cur.id || latest.phase === 'resolved') return;

    const dispatchedAt = new Date().toISOString();
    const updated: ActiveIncident = {
      ...latest,
      phase: 'dispatched',
      dispatchedAt,
      liveTrackToken: res.liveTrackToken,
      offlineFallbackOpened: res.offlineFallbackOpened,
      serverReached: res.ok,
      actions: res.actions,
    };

    const entry: IncidentHistoryEntry = {
      id: cur.id,
      type: cur.type,
      phase: 'dispatched',
      triggeredAt: cur.triggeredAt,
      dispatchedAt,
      resolvedAt: null,
      place: cur.place ?? null,
    };
    const nextHistory = [entry, ...get().history.filter((h) => h.id !== cur.id)];
    saveHistory(nextHistory);
    set({ active: updated, history: nextHistory });
  },

  async markSafe() {
    clearTimer();
    const cur = get().active;
    if (!cur) return;
    // Only incidents the server knows about need a server-side resolve (follow-up SMS + stop the live link).
    let pending = false;
    if (cur.phase === 'dispatched' || cur.phase === 'dispatching') {
      const ok = await resolveIncidentRemote(cur.id);
      if (!ok) {
        pending = true;
        addPendingResolve(cur.id);
      }
    }
    const resolvedAt = new Date().toISOString();
    const updated: ActiveIncident = { ...cur, phase: 'resolved', resolvedAt, resolvePending: pending };
    const entry: IncidentHistoryEntry = {
      id: cur.id,
      type: cur.type,
      phase: 'resolved',
      triggeredAt: cur.triggeredAt,
      dispatchedAt: cur.dispatchedAt,
      resolvedAt,
      place: cur.place ?? null,
    };
    const nextHistory = [entry, ...get().history.filter((h) => h.id !== cur.id)];
    saveHistory(nextHistory);
    set({ active: updated, history: nextHistory });
    crashResetter?.();
  },

  setActions(actions) {
    const cur = get().active;
    if (!cur) return;
    set({ active: { ...cur, actions } });
  },

  resetForTests() {
    clearTimer();
    set({ active: null, history: [] });
  },
}));


// ── "I'm safe" retries ────────────────────────────────────────────────────────
function addPendingResolve(id: string) {
  const ids = kv.getJson<string[]>(PENDING_RESOLVE_KEY, []);
  if (!ids.includes(id)) kv.setJson(PENDING_RESOLVE_KEY, [...ids, id]);
}

/** Retries every pending "I'm safe" once; returns the ids still pending. */
export async function flushPendingResolves(resolve: (id: string) => Promise<boolean> = resolveIncidentRemote): Promise<string[]> {
  const ids = kv.getJson<string[]>(PENDING_RESOLVE_KEY, []);
  const left: string[] = [];
  for (const id of ids) {
    if (!(await resolve(id))) left.push(id);
  }
  kv.setJson(PENDING_RESOLVE_KEY, left);
  const active = useIncidentStore.getState().active;
  if (active?.resolvePending && !left.includes(active.id)) {
    useIncidentStore.setState({ active: { ...active, resolvePending: false } });
  }
  return left;
}

/** Retries pending "I'm safe" messages at start-up, whenever connectivity returns and every 30 s. */
export function startPendingResolveWorker(intervalMs = 30_000): () => void {
  void flushPendingResolves();
  const off = onConnectivityChange(() => void flushPendingResolves());
  const timer = setInterval(() => {
    if (kv.getJson<string[]>(PENDING_RESOLVE_KEY, []).length > 0) void flushPendingResolves();
  }, intervalMs);
  return () => {
    off();
    clearInterval(timer);
  };
}
