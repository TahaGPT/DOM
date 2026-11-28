/**
 * Auto-pause state machine (F2.1):
 * - Speed < 3 km/h for 60 s -> 'paused'
 * - Speed > 8 km/h for 5 s  -> 'moving'
 * Prevents flapping in stop-and-go city traffic.
 */
export const AUTO_PAUSE_BELOW_KMH = 3;
export const AUTO_PAUSE_AFTER_MS = 60_000;
export const AUTO_RESUME_ABOVE_KMH = 8;
export const AUTO_RESUME_AFTER_MS = 5_000;

export type AutoPauseStatus = 'moving' | 'paused';

export type AutoPauseState = {
  status: AutoPauseStatus;
  /** Timestamp when the current transition condition first became true, or null if not pending. */
  pendingSinceMs: number | null;
};

export function createAutoPauseState(initial: AutoPauseStatus = 'moving'): AutoPauseState {
  return { status: initial, pendingSinceMs: null };
}

/**
 * Advances the auto-pause state machine with a new speed reading (m/s, or -1 if unknown) at timestamp `tMs`.
 * Returns the updated state and whether a transition occurred.
 */
export function stepAutoPause(
  state: AutoPauseState,
  speedMps: number,
  tMs: number,
): { state: AutoPauseState; changed: boolean } {
  const kmh = speedMps >= 0 ? speedMps * 3.6 : 0;

  if (state.status === 'moving') {
    if (kmh < AUTO_PAUSE_BELOW_KMH) {
      const since = state.pendingSinceMs ?? tMs;
      if (tMs - since >= AUTO_PAUSE_AFTER_MS) {
        return { state: { status: 'paused', pendingSinceMs: null }, changed: true };
      }
      return { state: { status: 'moving', pendingSinceMs: since }, changed: false };
    }
    return state.pendingSinceMs === null ? { state, changed: false } : { state: { status: 'moving', pendingSinceMs: null }, changed: false };
  }

  // status === 'paused'
  if (kmh > AUTO_RESUME_ABOVE_KMH) {
    const since = state.pendingSinceMs ?? tMs;
    if (tMs - since >= AUTO_RESUME_AFTER_MS) {
      return { state: { status: 'moving', pendingSinceMs: null }, changed: true };
    }
    return { state: { status: 'paused', pendingSinceMs: since }, changed: false };
  }
  return state.pendingSinceMs === null ? { state, changed: false } : { state: { status: 'paused', pendingSinceMs: null }, changed: false };
}

