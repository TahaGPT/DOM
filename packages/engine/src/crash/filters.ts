import type { MotionSample } from '../sim/types.ts';

const DEG_TO_RAD = Math.PI / 180;

/**
 * 1st-order high-pass filter to remove constant 1 g gravity from
 * `accelerationIncludingGravity` regardless of phone orientation.
 */
export class HighPassGravityFilter {
  private readonly alpha: number;
  private gx = 0;
  private gy = 0;
  private gz = 0;
  private initialized = false;

  constructor(alpha = 0.98) {
    this.alpha = alpha;
  }

  /** Returns gravity-removed acceleration components in g. */
  push(ax: number, ay: number, az: number): { x: number; y: number; z: number; mag: number } {
    if (!this.initialized) {
      this.gx = ax;
      this.gy = ay;
      this.gz = az;
      this.initialized = true;
      return { x: 0, y: 0, z: 0, mag: 0 };
    }
    this.gx = this.alpha * this.gx + (1 - this.alpha) * ax;
    this.gy = this.alpha * this.gy + (1 - this.alpha) * ay;
    this.gz = this.alpha * this.gz + (1 - this.alpha) * az;

    const x = ax - this.gx;
    const y = ay - this.gy;
    const z = az - this.gz;
    return { x, y, z, mag: Math.hypot(x, y, z) };
  }

  reset() {
    this.initialized = false;
    this.gx = 0;
    this.gy = 0;
    this.gz = 0;
  }
}

/**
 * 3-sample sliding window that takes the 2nd-largest (median of 3) value
 * to resist isolated single-sample sensor spikes while preserving real impacts.
 */
export class PeakWindow {
  private readonly buf: number[] = [];

  push(val: number): number {
    this.buf.push(val);
    if (this.buf.length > 3) this.buf.shift();
    if (this.buf.length < 3) return 0;
    const sorted = [...this.buf].sort((a, b) => a - b);
    return sorted[1]!;
  }

  reset() {
    this.buf.length = 0;
  }
}

/** Converts MotionSample rotation rate (deg/s) to angular speed magnitude (rad/s). */
export function rotationRadPerSec(sample: MotionSample): number {
  return Math.hypot(sample.rx, sample.ry, sample.rz) * DEG_TO_RAD;
}

/**
 * Rolling variance tracker for acceleration magnitude over a time window.
 * Used during DECEL to verify the bike and phone are stationary.
 */
export class StillnessVarianceTracker {
  private readonly samples: { t: number; mag: number }[] = [];

  push(t: number, mag: number, windowMs: number) {
    this.samples.push({ t, mag });
    const cutoff = t - windowMs;
    while (this.samples.length > 0 && this.samples[0]!.t < cutoff) {
      this.samples.shift();
    }
  }

  /** Variance of acceleration magnitude over the current window (g²). */
  variance(): number {
    const n = this.samples.length;
    if (n < 2) return Infinity;
    let sum = 0;
    for (const s of this.samples) sum += s.mag;
    const mean = sum / n;
    let sq = 0;
    for (const s of this.samples) {
      const d = s.mag - mean;
      sq += d * d;
    }
    return sq / n;
  }

  /** Duration currently covered in the window (ms). */
  spanMs(): number {
    if (this.samples.length < 2) return 0;
    return this.samples.at(-1)!.t - this.samples[0]!.t;
  }

  reset() {
    this.samples.length = 0;
  }
}
