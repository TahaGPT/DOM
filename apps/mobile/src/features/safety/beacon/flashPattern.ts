/**
 * Roadside beacon flash pattern & get-safe checklist (F3.7).
 *   - WCAG 2.3.1: never exceeds 3 flashes per second (<= 3 Hz).
 *   - Uses a 1.5 Hz cycle (667 ms full period: 334 ms orange / 333 ms white, or steady orange).
 *   - 20-minute auto-dim to prevent draining the phone battery on a long wait.
 */

export const MAX_FLASH_HZ = 3;
export const FLASH_PERIOD_MS = 667; // 1000 / 667 ≈ 1.50 Hz (well below 3 Hz)
export const AUTO_DIM_MS = 20 * 60_000;
export const AUTO_DIM_MINUTES = 20;

export type FlashPhase = 'orange' | 'white' | 'steady';

export type FlashStep = {
  phase: FlashPhase;
  durationMs: number;
};

/**
 * Computes the effective flash frequency in Hz for a cycle of steps.
 * Each transition between distinct phases counts as half a cycle; a full cycle
 * is the sum of step durations.
 */
export function computeFlashHz(periodMs: number): number {
  if (periodMs <= 0) return Infinity;
  return 1000 / periodMs;
}

/** Returns the 2-step high-visibility pattern (<= 3 Hz) or a single steady step. */
export function buildFlashPattern(steady: boolean): FlashStep[] {
  if (steady) {
    return [{ phase: 'steady', durationMs: FLASH_PERIOD_MS }];
  }
  const half = Math.ceil(FLASH_PERIOD_MS / 2);
  return [
    { phase: 'orange', durationMs: half },
    { phase: 'white', durationMs: FLASH_PERIOD_MS - half },
  ];
}

export type ChecklistKey =
  | 'offCarriageway'
  | 'checkPillion'
  | 'hazardLights'
  | 'behindBarrier';

export const GET_SAFE_CHECKLIST: ChecklistKey[] = [
  'offCarriageway',
  'checkPillion',
  'hazardLights',
  'behindBarrier',
];

export function isAutoDimmed(startedAtMs: number, nowMs: number): boolean {
  return Math.max(0, nowMs - startedAtMs) >= AUTO_DIM_MS;
}

export function formatBatteryLine(
  batteryPct: number | null,
  dimMinutes: number = AUTO_DIM_MINUTES,
): string {
  if (batteryPct === null) return `Dims in ${dimMinutes} min`;
  return `Battery ${Math.round(batteryPct)}% · dims in ${dimMinutes} min`;
}

