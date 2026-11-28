/**
 * Local ring buffer for near-trigger crash events (`crash_near_events`, F3.1).
 *
 * Stores IMPACT events that did not reach TRIGGER (e.g. pothole, touch cancel)
 * locally so thresholds can be tuned. Only uploaded if the user opted in to
 * "Help improve crash detection".
 */
import type { AbortReason } from '@dom/engine/crash';
import { kv } from '@/lib/kv';

const KEY = 'safety.crash_near_events';
const MAX_ENTRIES = 50;

export type NearTriggerEvent = {
  t0: number;
  peakG: number;
  speedBefore: number;
  reason: AbortReason;
  recordedAt: string;
};

export function listNearTriggers(): NearTriggerEvent[] {
  try {
    const raw = kv.get(KEY);
    if (!raw) return [];
    return JSON.parse(raw) as NearTriggerEvent[];
  } catch {
    return [];
  }
}

export function recordNearTrigger(event: Omit<NearTriggerEvent, 'recordedAt'>): void {
  const list = listNearTriggers();
  list.unshift({ ...event, recordedAt: new Date().toISOString() });
  if (list.length > MAX_ENTRIES) list.length = MAX_ENTRIES;
  try {
    kv.set(KEY, JSON.stringify(list));
  } catch {
    // ignore storage failures
  }
}

export function clearNearTriggers(): void {
  try {
    kv.set(KEY, '[]');
  } catch {
    // ignore
  }
}

