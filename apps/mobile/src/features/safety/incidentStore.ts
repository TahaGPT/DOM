/**
 * Incident lifecycle store (F3.2):
 *   idle → countdown (30 s) → dispatching → dispatched → resolved / cancelled
 *
 * - Ignores double TRIGGER while an incident is active (`countdown | dispatching | dispatched`)
 * - Supports "I'M OK" cancel at any time during countdown (resets CrashDetector)
 * - Supports "Send now" to skip the remaining countdown
 * - Persists incident history in `kv` for offline access in You → Safety
 */
import { create } from 'zustand';
import { kv } from '@/lib/kv';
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

function makeUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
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
      actions: [],
    };

    set({ active: incident });

    countdownTimer = setInterval(() => {
      const state = get();
      if (!state.active || state.active.id !== id || state.active.phase !== 'countdown') {
        clearTimer();
        return;
      }
      if (state.active.secondsRemaining <= 1) {
        clearTimer();
        void state.dispatchActive(dispatchDeps);
      } else {
        state.tickCountdown();
      }
    }, 1000);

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
    await resolveIncidentRemote(cur.id);
    const resolvedAt = new Date().toISOString();
    const updated: ActiveIncident = { ...cur, phase: 'resolved', resolvedAt };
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

