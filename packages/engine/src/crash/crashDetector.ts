import type { GpsFix, MotionSample } from '../sim/types.ts';
import {
  HighPassGravityFilter,
  PeakWindow,
  rotationRadPerSec,
  StillnessVarianceTracker,
} from './filters.ts';

export type CrashSensitivity = 'low' | 'medium' | 'high';

export type CrashDetectorState =
  | 'IDLE'
  | 'DISARMED'
  | 'ARMED'
  | 'IMPACT'
  | 'DECEL'
  | 'COOLDOWN';

export type SensitivityProfile = {
  /** Impact acceleration threshold in g (gravity removed). */
  gImp: number;
  /** Impact rotation rate threshold in rad/s. */
  wImp: number;
  /** Required stillness duration in ms before TRIGGER. */
  stillnessMs: number;
  /** Max allowed accel magnitude variance (g²) during stillness. */
  vStill: number;
};

export const SENSITIVITY_PROFILES: Record<CrashSensitivity, SensitivityProfile> = {
  low:    { gImp: 6.0, wImp: 10, stillnessMs: 10_000, vStill: 0.05 },
  medium: { gImp: 4.5, wImp: 8,  stillnessMs: 8_000,  vStill: 0.05 },
  high:   { gImp: 3.5, wImp: 6,  stillnessMs: 8_000,  vStill: 0.05 },
};

export const ARM_SPEED_KMH = 20;
export const ARM_HOLD_MS = 10_000;
export const IMPACT_DECEL_WINDOW_MS = 5_000;
export const DECEL_SPEED_KMH = 5;
export const STILL_SPEED_KMH = 3;
export const RESUME_MOVING_KMH = 10;
export const TOUCH_SUPPRESS_MS = 2_000;

export type AbortReason = 'pothole_or_moving' | 'touch' | 'moving' | 'disabled';

export type CrashContext = {
  t0: number;
  peakG: number;
  peakOmega: number;
  speedBefore: number; // km/h
  location: { lat: number; lng: number } | null;
  heading: number;
};

export type CrashDetectorEvent =
  | { type: 'ARMED' }
  | { type: 'DISARMED' }
  | { type: 'IMPACT'; t0: number; peakG: number; peakOmega: number; speedBefore: number }
  | { type: 'CANDIDATE'; t0: number }
  | { type: 'TRIGGER'; context: CrashContext }
  | { type: 'ABORT'; reason: AbortReason; t0: number; peakG: number; speedBefore: number };

export type CrashDetectorListener = (event: CrashDetectorEvent) => void;

/**
 * Pure, time-injected crash detection state machine (F3.1).
 *
 * Sequence required for TRIGGER:
 *   1. ARMED: GPS speed > 20 km/h within the last 10 s
 *   2. IMPACT: |a| > G_imp OR |ω| > W_imp (3-sample peak window, gravity removed)
 *   3. DECEL: GPS speed < 5 km/h within 5 s of t0
 *   4. TRIGGER: stillness (accel variance < V_still AND speed < 3 km/h) for stillnessMs
 *      with no screen touch in the last 2 s.
 */
export class CrashDetector {
  private state: CrashDetectorState = 'IDLE';
  private sensitivity: CrashSensitivity;
  private active = false;
  private enabled = true;

  private readonly gravityFilter = new HighPassGravityFilter();
  private readonly accelPeak = new PeakWindow();
  private readonly gyroPeak = new PeakWindow();
  private readonly stillness = new StillnessVarianceTracker();

  private lastSpeedKmh = 0;
  private lastAboveArmSpeedMs: number | null = null;
  private lastLocation: { lat: number; lng: number } | null = null;
  private lastHeading = -1;
  private lastTouchMs: number | null = null;

  // Current candidate / impact metadata
  private t0 = 0;
  private peakG = 0;
  private peakOmega = 0;
  private speedBefore = 0;
  private decelEnteredMs = 0;

  private readonly listeners = new Set<CrashDetectorListener>();

  constructor(sensitivity: CrashSensitivity = 'medium') {
    this.sensitivity = sensitivity;
  }

  subscribe(fn: CrashDetectorListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(ev: CrashDetectorEvent) {
    for (const fn of this.listeners) fn(ev);
  }

  getState(): CrashDetectorState {
    return this.state;
  }

  getSensitivity(): CrashSensitivity {
    return this.sensitivity;
  }

  setSensitivity(s: CrashSensitivity) {
    this.sensitivity = s;
  }

  /** Target sampling rate in Hz for battery-aware adaptive sampling. */
  getSamplingHz(): 0 | 10 | 50 {
    if (this.state === 'IDLE' || this.state === 'COOLDOWN') return 0;
    if (this.state === 'DISARMED') return 10;
    return 50; // ARMED, IMPACT, DECEL
  }

  /** Enable/disable detector based on active ride & user safety setting. */
  setActive(active: boolean, enabled = true) {
    this.active = active;
    this.enabled = enabled;
    if (!active || !enabled) {
      if (this.state === 'IMPACT' || this.state === 'DECEL') {
        this.emit({
          type: 'ABORT',
          reason: 'disabled',
          t0: this.t0,
          peakG: this.peakG,
          speedBefore: this.speedBefore,
        });
      }
      this.state = 'IDLE';
      this.resetFilters();
      return;
    }
    if (this.state === 'IDLE') {
      this.state = 'DISARMED';
      this.emit({ type: 'DISARMED' });
    }
  }

  /** Record a global screen touch (suppresses DECEL for 2 s). */
  recordTouch(tMs: number) {
    this.lastTouchMs = tMs;
    if (this.state === 'DECEL') {
      this.abortToArmed('touch');
    }
  }

  /** Reset from COOLDOWN back to DISARMED/ARMED (called by F3.2 after alert closes). */
  reset() {
    this.resetFilters();
    if (!this.active || !this.enabled) {
      this.state = 'IDLE';
      return;
    }
    this.state = 'DISARMED';
    this.emit({ type: 'DISARMED' });
  }

  pushGps(fix: GpsFix) {
    if (this.state === 'IDLE' || this.state === 'COOLDOWN') return;

    const speedKmh = fix.speed >= 0 ? fix.speed * 3.6 : this.lastSpeedKmh;
    this.lastSpeedKmh = speedKmh;
    this.lastLocation = { lat: fix.lat, lng: fix.lng };
    this.lastHeading = fix.heading;

    if (speedKmh > ARM_SPEED_KMH) {
      this.lastAboveArmSpeedMs = fix.t;
      if (this.state === 'DISARMED') {
        this.accelPeak.reset();
        this.gyroPeak.reset();
        this.state = 'ARMED';
        this.emit({ type: 'ARMED' });
      }
    } else if (
      this.state === 'ARMED' &&
      this.lastAboveArmSpeedMs !== null &&
      fix.t - this.lastAboveArmSpeedMs > ARM_HOLD_MS
    ) {
      this.state = 'DISARMED';
      this.emit({ type: 'DISARMED' });
    }

    if (this.state === 'IMPACT') {
      if (speedKmh < DECEL_SPEED_KMH && fix.t - this.t0 <= IMPACT_DECEL_WINDOW_MS) {
        this.enterDecel(fix.t);
      } else if (fix.t - this.t0 > IMPACT_DECEL_WINDOW_MS) {
        this.abortToArmed('pothole_or_moving');
      }
    } else if (this.state === 'DECEL') {
      if (speedKmh > RESUME_MOVING_KMH) {
        this.abortToArmed('moving');
      } else {
        this.checkStillnessTrigger(fix.t);
      }
    }
  }

  pushMotion(sample: MotionSample) {
    if (this.state === 'IDLE' || this.state === 'COOLDOWN') return;

    const linear = this.gravityFilter.push(sample.ax, sample.ay, sample.az);
    const gPeak = this.accelPeak.push(linear.mag);
    const omegaPeak = this.gyroPeak.push(rotationRadPerSec(sample));
    const profile = SENSITIVITY_PROFILES[this.sensitivity];

    if (this.state === 'ARMED') {
      if (gPeak > profile.gImp || omegaPeak > profile.wImp) {
        this.state = 'IMPACT';
        this.t0 = sample.t;
        this.peakG = gPeak;
        this.peakOmega = omegaPeak;
        this.speedBefore = this.lastSpeedKmh;
        this.emit({
          type: 'IMPACT',
          t0: this.t0,
          peakG: this.peakG,
          peakOmega: this.peakOmega,
          speedBefore: this.speedBefore,
        });
      }
      return;
    }

    if (this.state === 'IMPACT') {
      if (gPeak > this.peakG) this.peakG = gPeak;
      if (omegaPeak > this.peakOmega) this.peakOmega = omegaPeak;

      if (sample.t - this.t0 > IMPACT_DECEL_WINDOW_MS) {
        // 5 s elapsed without speed dropping below 5 km/h → pothole / bump
        this.abortToArmed('pothole_or_moving');
      }
      return;
    }

    if (this.state === 'DECEL') {
      if (this.isTouchSuppressed(sample.t)) {
        this.abortToArmed('touch');
        return;
      }
      this.stillness.push(sample.t, linear.mag, profile.stillnessMs);
      this.checkStillnessTrigger(sample.t);
    }
  }

  private enterDecel(tMs: number) {
    this.state = 'DECEL';
    this.decelEnteredMs = tMs;
    this.stillness.reset();
    this.emit({ type: 'CANDIDATE', t0: this.t0 });
  }

  private checkStillnessTrigger(nowMs: number) {
    if (this.state !== 'DECEL') return;
    if (this.isTouchSuppressed(nowMs)) {
      this.abortToArmed('touch');
      return;
    }
    const profile = SENSITIVITY_PROFILES[this.sensitivity];
    if (nowMs - this.decelEnteredMs < profile.stillnessMs) return;
    if (this.lastSpeedKmh >= STILL_SPEED_KMH) return;
    if (this.stillness.spanMs() < profile.stillnessMs * 0.75) return;
    if (this.stillness.variance() >= profile.vStill) return;

    this.state = 'COOLDOWN';
    this.emit({
      type: 'TRIGGER',
      context: {
        t0: this.t0,
        peakG: Number(this.peakG.toFixed(2)),
        peakOmega: Number(this.peakOmega.toFixed(2)),
        speedBefore: Number(this.speedBefore.toFixed(1)),
        location: this.lastLocation,
        heading: this.lastHeading,
      },
    });
  }

  private isTouchSuppressed(nowMs: number): boolean {
    return this.lastTouchMs !== null && nowMs - this.lastTouchMs <= TOUCH_SUPPRESS_MS;
  }

  private abortToArmed(reason: AbortReason) {
    this.emit({
      type: 'ABORT',
      reason,
      t0: this.t0,
      peakG: Number(this.peakG.toFixed(2)),
      speedBefore: Number(this.speedBefore.toFixed(1)),
    });
    this.stillness.reset();
    this.state = 'ARMED';
  }

  private resetFilters() {
    this.gravityFilter.reset();
    this.accelPeak.reset();
    this.gyroPeak.reset();
    this.stillness.reset();
    this.lastAboveArmSpeedMs = null;
  }
}
