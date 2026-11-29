/**
 * Event creation wizard store & validation (F4.1):
 *   - 4 steps: basics → route → details → review
 *   - Smart defaults: next Saturday 07:00, pace 'steady', bikeClass 'any', capacity null, visibility 'public'
 *   - Draft persisted to kv (`event_draft`) on every change
 *   - Explicit `canPublish` reasons list for disabled-button explanation (HCI Week 2 / N5)
 */
import { create } from 'zustand';
import { kv } from '@/lib/kv';
import type { WaypointStop } from './routing';

export type EventPace = 'chill' | 'steady' | 'spirited';
export type EventBikeClass = 'any' | '70cc' | '125cc' | '150cc' | 'big';
export type EventVisibility = 'public' | 'unlisted' | 'private';
export type CoverPreset = 'sunset' | 'midnight' | 'canyon' | 'city';

export type EventDraft = {
  serverId: string | null;
  shareCode: string | null;
  title: string;
  startsAtIso: string;
  coverPreset: CoverPreset;
  coverLocalUri: string | null;
  coverPath: string | null;
  meetLat: number | null;
  meetLng: number | null;
  meetName: string;
  destLat: number | null;
  destLng: number | null;
  destName: string;
  waypoints: WaypointStop[];
  routePolyline: string | null;
  distanceM: number | null;
  durationS: number | null;
  skipRoute: boolean;
  pace: EventPace;
  bikeClass: EventBikeClass;
  capacity: number | null;
  visibility: EventVisibility;
  requiresApproval: boolean;
  rules: string;
};

export const EVENT_DRAFT_KEY = 'event_draft';
export const MAX_RULES_LENGTH = 500;

export function nextSaturday7amIso(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const day = d.getDay(); // 0 = Sun, 6 = Sat
  let daysAhead = (6 - day + 7) % 7;
  if (daysAhead === 0 && d.getHours() >= 7) {
    daysAhead = 7;
  }
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate() + daysAhead, 7, 0, 0, 0);
  return target.toISOString();
}

export function createDefaultDraft(nowMs: number = Date.now()): EventDraft {
  return {
    serverId: null,
    shareCode: null,
    title: '',
    startsAtIso: nextSaturday7amIso(nowMs),
    coverPreset: 'sunset',
    coverLocalUri: null,
    coverPath: null,
    meetLat: null,
    meetLng: null,
    meetName: '',
    destLat: null,
    destLng: null,
    destName: '',
    waypoints: [],
    routePolyline: null,
    distanceM: null,
    durationS: null,
    skipRoute: false,
    pace: 'steady',
    bikeClass: 'any',
    capacity: null,
    visibility: 'public',
    requiresApproval: false,
    rules: '',
  };
}

export type ValidationResult = {
  ok: boolean;
  reasons: EventValidationReason[];
};

export type EventValidationReason =
  | 'events.validation.title'
  | 'events.validation.futureDate'
  | 'events.validation.meetingPoint';

export function validateBasics(draft: EventDraft, nowMs: number = Date.now()): ValidationResult {
  const reasons: EventValidationReason[] = [];
  if (draft.title.trim().length < 2) {
    reasons.push('events.validation.title');
  }
  const startsMs = Date.parse(draft.startsAtIso);
  if (!Number.isFinite(startsMs) || startsMs <= nowMs) {
    reasons.push('events.validation.futureDate');
  }
  return { ok: reasons.length === 0, reasons };
}

export function validateRouteStep(draft: EventDraft): ValidationResult {
  const reasons: EventValidationReason[] = [];
  if (draft.meetLat === null || draft.meetLng === null || draft.meetName.trim().length === 0) {
    reasons.push('events.validation.meetingPoint');
  }
  return { ok: reasons.length === 0, reasons };
}

export function canPublishDraft(draft: EventDraft, nowMs: number = Date.now()): ValidationResult {
  const basics = validateBasics(draft, nowMs);
  const route = validateRouteStep(draft);
  const reasons = [...basics.reasons, ...route.reasons];
  return { ok: reasons.length === 0, reasons };
}

export function saveDraftToKv(draft: EventDraft): void {
  kv.setJson(EVENT_DRAFT_KEY, draft);
}

export function loadDraftFromKv(): EventDraft | null {
  const saved = kv.getJson<EventDraft | null>(EVENT_DRAFT_KEY, null);
  if (!saved || typeof saved.title !== 'string') return null;
  return {
    ...createDefaultDraft(),
    ...saved,
    waypoints: Array.isArray(saved.waypoints) ? saved.waypoints : [],
  };
}

export function clearDraftFromKv(): void {
  kv.remove(EVENT_DRAFT_KEY);
}

export function hasResumableDraft(): boolean {
  const d = loadDraftFromKv();
  if (!d) return false;
  return d.title.trim().length > 0 || d.meetName.trim().length > 0 || d.serverId !== null;
}

type CreateStoreState = {
  draft: EventDraft;
  patchDraft: (patch: Partial<EventDraft>) => void;
  resetDraft: () => void;
  restoreDraft: () => boolean;
};

export const useEventCreateStore = create<CreateStoreState>((set, get) => ({
  draft: createDefaultDraft(),
  patchDraft: (patch) => {
    const next: EventDraft = {
      ...get().draft,
      ...patch,
      rules: (patch.rules ?? get().draft.rules).slice(0, MAX_RULES_LENGTH),
    };
    saveDraftToKv(next);
    set({ draft: next });
  },
  resetDraft: () => {
    clearDraftFromKv();
    set({ draft: createDefaultDraft() });
  },
  restoreDraft: () => {
    const saved = loadDraftFromKv();
    if (!saved) return false;
    set({ draft: saved });
    return true;
  },
}));
