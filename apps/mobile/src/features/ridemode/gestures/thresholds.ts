/**
 * Gesture classification thresholds (F2.3).
 *
 * HCI: Swipes must cover > 40% of screen dimension and exceed velocity threshold
 * to prevent accidental triggers from bumps and rain (Slip prevention, Lecture 04).
 * Edge margin (24 dp) avoids conflicting with OS back-swipe gestures.
 */

export type GestureId = 'doubleTap' | 'swipeUp' | 'swipeDown' | 'swipeLeft' | 'swipeRight';
export type SensitivityMode = 'standard' | 'gloves';

export const EDGE_MARGIN_DP = 24;
export const MAX_OFF_AXIS_DEG = 30;

export const SENSITIVITY_THRESHOLDS: Record<
  SensitivityMode,
  { minDistanceRatio: number; minVelocityPxPerS: number }
> = {
  standard: { minDistanceRatio: 0.4, minVelocityPxPerS: 800 },
  gloves: { minDistanceRatio: 0.35, minVelocityPxPerS: 600 },
};

export type PanSample = {
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  startX?: number;
  sensitivity?: SensitivityMode;
};

/**
 * Classifies a completed pan gesture into one of the four directional swipes,
 * or null if it fails distance, velocity, off-axis angle, or edge-margin checks.
 */
export function classifyPanGesture(sample: PanSample): Exclude<GestureId, 'doubleTap'> | null {
  const { dx, dy, vx, vy, width, height, startX, sensitivity = 'standard' } = sample;
  if (width <= 0 || height <= 0) return null;

  // Reject swipes starting within 24 dp of the left/right screen edges (OS back gesture conflict)
  if (startX !== undefined && (startX < EDGE_MARGIN_DP || startX > width - EDGE_MARGIN_DP)) {
    return null;
  }

  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  if (absDx === 0 && absDy === 0) return null;

  const { minDistanceRatio, minVelocityPxPerS } = SENSITIVITY_THRESHOLDS[sensitivity];

  // Off-axis angle from the dominant cardinal axis
  const minor = Math.min(absDx, absDy);
  const major = Math.max(absDx, absDy);
  const offAxisDeg = (Math.atan2(minor, major) * 180) / Math.PI;
  if (offAxisDeg > MAX_OFF_AXIS_DEG) return null;

  if (absDx >= absDy) {
    if (absDx < width * minDistanceRatio) return null;
    if (Math.abs(vx) < minVelocityPxPerS) return null;
    return dx < 0 ? 'swipeLeft' : 'swipeRight';
  }

  if (absDy < height * minDistanceRatio) return null;
  if (Math.abs(vy) < minVelocityPxPerS) return null;
  return dy < 0 ? 'swipeUp' : 'swipeDown';
}

