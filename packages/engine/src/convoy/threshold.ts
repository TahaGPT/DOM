/** How far apart is "too far" (F4.5): 1 km or one minute of riding, whichever is more. Leaving the state needs 0.6 × that. */
export const MIN_THRESHOLD_M = 1000;
export const EXIT_FRACTION = 0.6;
export const SUSTAIN_MS = 20_000;

export const gapThreshold = (packSpeedMps: number) => Math.max(MIN_THRESHOLD_M, 60 * Math.max(0, packSpeedMps));
export const exitThreshold = (packSpeedMps: number) => EXIT_FRACTION * gapThreshold(packSpeedMps);
