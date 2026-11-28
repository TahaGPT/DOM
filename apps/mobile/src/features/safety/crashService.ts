/**
 * Crash detection service (F3.1).
 *
 * Bridges `motionHub` + `locationHub` (F1.7) and `useRideStore` (F2.1) into
 * `@dom/engine/crash`'s pure `CrashDetector` state machine.
 *
 * Responsibilities:
 *   - Only subscribes to sensors when a ride is active AND crash detection is enabled
 *   - Adaptive sampling: 10 Hz when DISARMED (< 20 km/h), 50 Hz when ARMED/IMPACT/DECEL
 *   - Forwards global screen touches to suppress false DECEL triggers
 *   - Logs near-trigger ABORT events locally (`nearTriggerLog.ts`)
 *   - Emits `CrashDetectorEvent`s to subscribers (consumed by F3.2 countdown & dev overlay)
 */
import {
  CrashDetector,
  type CrashDetectorEvent,
  type CrashDetectorListener,
  type CrashDetectorState,
  type CrashSensitivity,
} from '@dom/engine/crash';
import { locationHub, motionHub } from '@/sim/sensors';
import { useRideStore } from '@/features/ride/rideStore';
import { useCrashSettings } from './crashSettings';
import { registerCrashResetter } from './incidentStore';
import { recordNearTrigger } from './nearTriggerLog';

export type SamplingRateListener = (hz: 0 | 10 | 50) => void;

export class CrashService {
  private readonly detector: CrashDetector;
  private unsubLocation: (() => void) | null = null;
  private unsubMotion: (() => void) | null = null;
  private lastHz: 0 | 10 | 50 = 0;
  private readonly samplingListeners = new Set<SamplingRateListener>();

  constructor(sensitivity: CrashSensitivity = 'medium') {
    this.detector = new CrashDetector(sensitivity);
    this.detector.subscribe((ev) => {
      if (ev.type === 'ABORT' && ev.reason !== 'disabled') {
        recordNearTrigger({
          t0: ev.t0,
          peakG: ev.peakG,
          speedBefore: ev.speedBefore,
          reason: ev.reason,
        });
      }
      this.checkSamplingChange();
    });
  }

  getState(): CrashDetectorState {
    return this.detector.getState();
  }

  getSamplingHz(): 0 | 10 | 50 {
    return this.detector.getSamplingHz();
  }

  subscribeEvents(fn: CrashDetectorListener): () => void {
    return this.detector.subscribe(fn);
  }

  subscribeSamplingHz(fn: SamplingRateListener): () => void {
    this.samplingListeners.add(fn);
    return () => this.samplingListeners.delete(fn);
  }

  setSensitivity(s: CrashSensitivity) {
    this.detector.setSensitivity(s);
  }

  recordScreenTouch(tMs = Date.now()) {
    this.detector.recordTouch(tMs);
    this.checkSamplingChange();
  }

  resetAfterAlert() {
    this.detector.reset();
    this.checkSamplingChange();
  }

  /** Syncs sensor subscriptions with ride active + enabled state. */
  syncActive(rideActive: boolean, enabled: boolean) {
    const shouldRun = rideActive && enabled;
    this.detector.setActive(rideActive, enabled);

    if (shouldRun && !this.unsubLocation && !this.unsubMotion) {
      this.unsubLocation = locationHub.subscribe((fix) => {
        this.detector.pushGps(fix);
        this.checkSamplingChange();
      });
      this.unsubMotion = motionHub.subscribe((sample) => {
        this.detector.pushMotion(sample);
        this.checkSamplingChange();
      });
    } else if (!shouldRun) {
      this.unsubLocation?.();
      this.unsubMotion?.();
      this.unsubLocation = null;
      this.unsubMotion = null;
    }

    this.checkSamplingChange();
  }

  private checkSamplingChange() {
    const hz = this.detector.getSamplingHz();
    if (hz !== this.lastHz) {
      this.lastHz = hz;
      for (const fn of this.samplingListeners) fn(hz);
    }
  }
}

export const crashService = new CrashService(useCrashSettings.getState().sensitivity);

/** Starts reactive binding to `useRideStore` + `useCrashSettings` (called once at app root). */
export function startCrashServiceBinding(): () => void {
  registerCrashResetter(() => crashService.resetAfterAlert());
  const sync = () => {
    const rideStatus = useRideStore.getState().status;
    const active = rideStatus === 'recording' || rideStatus === 'paused';
    const settings = useCrashSettings.getState();
    crashService.setSensitivity(settings.sensitivity);
    crashService.syncActive(active, settings.effectiveEnabled());
  };

  sync();
  const unsubRide = useRideStore.subscribe(sync);
  const unsubSettings = useCrashSettings.subscribe(sync);
  return () => {
    unsubRide();
    unsubSettings();
    crashService.syncActive(false, false);
  };
}

export type { CrashDetectorEvent };

