import type { GpsFix } from '../sim/types.ts';
import { createAutoPauseState, stepAutoPause, type AutoPauseState, type AutoPauseStatus } from './autoPause.ts';
import { filterGpsFix } from './filter.ts';

export const ELEVATION_HYSTERESIS_M = 3;
export const MAX_SPEED_WINDOW_MS = 5_000;

export type RideStats = {
  distanceM: number;
  movingMs: number;
  elapsedMs: number;
  avgKmh: number;
  maxKmh: number;
  elevGainM: number;
  pointCount: number;
  autoPauseStatus: AutoPauseStatus;
};

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Incremental ride statistics tracker (F2.1).
 * Handles GPS filtering, auto-pause exclusion, 5 s rolling median max speed, and 3 m elevation hysteresis.
 */
export class RideStatsTracker {
  private prevFix: GpsFix | null = null;
  private startMs: number | null = null;
  private lastMs: number | null = null;
  private distanceM = 0;
  private movingMs = 0;
  private maxKmh = 0;
  private elevGainM = 0;
  private elevAnchor: number | null = null;
  private elevPeak: number | null = null;
  private pointCount = 0;
  private speedWindow: Array<{ t: number; kmh: number }> = [];
  private autoPause: AutoPauseState = createAutoPauseState('moving');
  private manualPaused = false;

  setManualPaused(paused: boolean) {
    this.manualPaused = paused;
  }

  push(fix: GpsFix): { accepted: boolean; autoPausedChanged: boolean } {
    const res = filterGpsFix(fix, this.prevFix);
    if (!res.accepted) return { accepted: false, autoPausedChanged: false };

    if (this.startMs === null) this.startMs = fix.t;
    this.lastMs = fix.t;
    this.pointCount += 1;

    const speedMps = fix.speed >= 0 ? fix.speed : res.dtMs > 0 ? res.distanceM / (res.dtMs / 1000) : 0;
    const ap = stepAutoPause(this.autoPause, speedMps, fix.t);
    this.autoPause = ap.state;

    const isPaused = this.manualPaused || this.autoPause.status === 'paused';
    if (!isPaused && this.prevFix !== null) {
      this.distanceM += res.distanceM;
      this.movingMs += res.dtMs;
    }

    // 5 s rolling median for max speed so single GPS spikes are ignored
    const kmh = speedMps * 3.6;
    this.speedWindow.push({ t: fix.t, kmh });
    const cutoff = fix.t - MAX_SPEED_WINDOW_MS;
    while (this.speedWindow.length > 0 && this.speedWindow[0]!.t < cutoff) {
      this.speedWindow.shift();
    }
    if (!isPaused && this.speedWindow.length >= 3) {
      const med = median(this.speedWindow.map((s) => s.kmh));
      if (med > this.maxKmh) this.maxKmh = med;
    }

    // Elevation gain with 3 m hysteresis
    if (typeof fix.alt === 'number' && Number.isFinite(fix.alt)) {
      if (this.elevAnchor === null || this.elevPeak === null) {
        this.elevAnchor = fix.alt;
        this.elevPeak = fix.alt;
      } else if (fix.alt > this.elevPeak) {
        this.elevPeak = fix.alt;
        if (this.elevPeak - this.elevAnchor >= ELEVATION_HYSTERESIS_M) {
          this.elevGainM += this.elevPeak - this.elevAnchor;
          this.elevAnchor = this.elevPeak;
        }
      } else if (this.elevPeak - fix.alt >= ELEVATION_HYSTERESIS_M) {
        // Descended past hysteresis band: reset trough/peak to follow the descent
        this.elevAnchor = fix.alt;
        this.elevPeak = fix.alt;
      }
    }

    this.prevFix = fix;
    return { accepted: true, autoPausedChanged: ap.changed };
  }

  snapshot(): RideStats {
    const elapsedMs = this.startMs !== null && this.lastMs !== null ? Math.max(0, this.lastMs - this.startMs) : 0;
    const avgKmh = this.movingMs > 0 ? (this.distanceM / 1000) / (this.movingMs / 3_600_000) : 0;
    return {
      distanceM: Math.round(this.distanceM),
      movingMs: this.movingMs,
      elapsedMs,
      avgKmh: Number(avgKmh.toFixed(1)),
      maxKmh: Number(this.maxKmh.toFixed(1)),
      elevGainM: Math.round(this.elevGainM),
      pointCount: this.pointCount,
      autoPauseStatus: this.autoPause.status,
    };
  }
}

/** Computes ride stats over a full sequence of GPS fixes. */
export function computeRideStats(fixes: readonly GpsFix[]): RideStats {
  const tracker = new RideStatsTracker();
  for (const fix of fixes) tracker.push(fix);
  return tracker.snapshot();
}

