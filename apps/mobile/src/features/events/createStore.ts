/**
 * Create-ride wizard state (F4.1). The system remembers, not the rider (memory burden, Week 1/2):
 * every field lives here, is mirrored to local storage after each change, and survives the app being killed
 * ("Resume draft"). Validation is pure so the wizard can list exactly why Publish is disabled (N5).
 */
import { create } from 'zustand';
import { kv } from '@/lib/kv';
import type { EventDraft, EventRecord, Pace } from './types';

export const DRAFT_KEY = (uid: string) => `event.draft.${uid}`;
export const TITLE_MIN = 3;
export const TITLE_MAX = 80;
export const RULES_MAX = 500;
export const MAX_STOPS = 5;

/** Next Saturday at 07:00 local time (if today is Saturday before 05:00, today). */
export function defaultStart(now = new Date()): string {
  const d = new Date(now);
  d.setSeconds(0, 0);
  const daysToSat = (6 - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + (daysToSat === 0 && d.getHours() >= 5 ? 7 : daysToSat));
  d.setHours(7, 0, 0, 0);
  return d.toISOString();
}

export function emptyDraft(now = new Date()): EventDraft {
  return {
    id: null,
    title: '',
    description: '',
    coverPreset: 'dusk',
    coverPath: null,
    startsAt: defaultStart(now),
    meet: null,
    dest: null,
    waypoints: [],
    route: null,
    skipRoute: false,
    pace: 'steady' as Pace,
    bikeClass: 'any',
    capacity: null,
    visibility: 'public',
    approvalRequired: false,
    rules: '',
  };
}

export type Step = 'basics' | 'route' | 'details' | 'review';
/** i18n keys under events.create.reasons.* */
export type Reason = 'title' | 'titleLong' | 'time' | 'timePast' | 'meet' | 'route' | 'rulesLong' | 'capacity';

export function stepReasons(step: Step, d: EventDraft, now = Date.now()): Reason[] {
  const out: Reason[] = [];
  if (step === 'basics' || step === 'review') {
    const len = d.title.trim().length;
    if (len < TITLE_MIN) out.push('title');
    if (len > TITLE_MAX) out.push('titleLong');
    const t = Date.parse(d.startsAt);
    if (!Number.isFinite(t)) out.push('time');
    else if (t < now) out.push('timePast');
  }
  if (step === 'route' || step === 'review') {
    if (!d.meet) out.push('meet');
    if (d.dest && !d.route && !d.skipRoute) out.push('route');
  }
  if (step === 'details' || step === 'review') {
    if (d.rules.length > RULES_MAX) out.push('rulesLong');
    if (d.capacity !== null && (d.capacity < 2 || d.capacity > 500)) out.push('capacity');
  }
  return out;
}

/** Everything that must be fixed before Publish; empty = ready. */
export const publishReasons = (d: EventDraft, now = Date.now()) => stepReasons('review', d, now);

/** A draft is worth saving to the server once Step 1 is valid (spec: server status='draft'). */
export const basicsValid = (d: EventDraft, now = Date.now()) => stepReasons('basics', d, now).length === 0;

type Store = {
  uid: string | null;
  draft: EventDraft;
  /** true when a saved draft from an earlier session exists and hasn't been resumed or discarded yet */
  resumable: boolean;
  /** set while editing an already-published ride (Review saves changes instead of publishing) */
  editing: EventRecord | null;
  open: (uid: string) => void;
  startEdit: (record: EventRecord, draft: EventDraft) => void;
  resume: () => void;
  discard: () => void;
  set: (patch: Partial<EventDraft>) => void;
  reset: () => void;
};

const persist = (uid: string | null, d: EventDraft) => {
  if (uid) kv.setJson(DRAFT_KEY(uid), d);
};

export const useCreateRide = create<Store>((set, get) => ({
  uid: null,
  draft: emptyDraft(),
  resumable: false,
  editing: null,
  open(uid) {
    const saved = kv.getJson<EventDraft | null>(DRAFT_KEY(uid), null);
    const hasContent = !!saved && (saved.title.trim() !== '' || saved.meet !== null);
    set({ uid, draft: emptyDraft(), resumable: hasContent, editing: null });
  },
  startEdit(record, draft) {
    // edits of a published ride are not mirrored into the new-ride draft slot
    set({ uid: null, draft, resumable: false, editing: record });
  },
  resume() {
    const { uid } = get();
    if (!uid) return;
    const saved = kv.getJson<EventDraft | null>(DRAFT_KEY(uid), null);
    if (saved) set({ draft: { ...emptyDraft(), ...saved }, resumable: false });
  },
  discard() {
    const { uid } = get();
    if (uid) kv.remove(DRAFT_KEY(uid));
    set({ draft: emptyDraft(), resumable: false });
  },
  set(patch) {
    const { uid, draft } = get();
    const next = { ...draft, ...patch };
    // changing the meeting point or destination invalidates a drawn route
    if (('meet' in patch || 'dest' in patch || 'waypoints' in patch) && !('route' in patch)) next.route = null;
    set({ draft: next, resumable: false });
    persist(uid, next);
  },
  reset() {
    const { uid } = get();
    if (uid) kv.remove(DRAFT_KEY(uid));
    set({ draft: emptyDraft(), resumable: false, editing: null });
  },
}));
