/**
 * Ride recording Zustand store & state machine (F2.1).
 * States: idle -> starting -> recording <-> paused -> stopping -> idle.
 * Other features (HUD F2.2, crash detector F3.1, convoy F4.4) subscribe to `useRideStore`.
 */
import { create } from 'zustand';
import {
  encodePolyline,
  RideStatsTracker,
  simplifyPath,
  type GpsFix,
  type RideStats,
} from '@dom/engine/ride';
import { queue, uuidV4 } from '@/lib/queueExport';
import { autoSaveParking } from '@/features/parking/store';
import { ensureActivityQueueHandler, type ActivitySavePayload } from './api';
import {
  getRideStorage,
  type LocalActivitySummary,
  type RideMode,
  type RideStorage,
} from './rideStorage';
import { analyseAndKeep } from '@/features/analytics/store';

export type RideLifecycleState = 'idle' | 'starting' | 'recording' | 'paused' | 'stopping';

export type StartRideOptions = {
  bikeId: string | null;
  mode: RideMode;
  eventId?: string | null;
  simulated?: boolean;
};

export type RideStoreState = {
  status: RideLifecycleState;
  rideLocalId: string | null;
  clientId: string | null;
  mode: RideMode;
  bikeId: string | null;
  eventId: string | null;
  startedAt: string | null;
  simulated: boolean;
  stats: RideStats;
  lastFix: GpsFix | null;
  lastSavedActivity: LocalActivitySummary | null;
  lowBatteryWarning: boolean;
  rainLockPreferred: boolean;
  recoverableRide: { rideLocalId: string; startedAt: string; pointCount: number } | null;

  startRide: (opts: StartRideOptions) => boolean;
  markRecording: () => boolean;
  pauseRide: () => boolean;
  resumeRide: () => boolean;
  stopRide: () => LocalActivitySummary | null;
  discardRide: () => void;
  pushFix: (fix: GpsFix) => void;
  setLowBatteryWarning: (low: boolean) => void;
  setRainLockPreferred: (preferred: boolean) => void;
  checkRecoverableRide: () => boolean;
  recoverAndResume: () => boolean;
  resetForTests: () => void;
};

const EMPTY_STATS: RideStats = {
  distanceM: 0,
  movingMs: 0,
  elapsedMs: 0,
  avgKmh: 0,
  maxKmh: 0,
  elevGainM: 0,
  pointCount: 0,
  autoPauseStatus: 'moving',
};

let tracker = new RideStatsTracker();
let storageOverride: RideStorage | null = null;
const storage = () => storageOverride ?? getRideStorage();

export function setRideStorageForTests(s: RideStorage | null) {
  storageOverride = s;
}

export const useRideStore = create<RideStoreState>((set, get) => ({
  status: 'idle',
  rideLocalId: null,
  clientId: null,
  mode: 'solo',
  bikeId: null,
  eventId: null,
  startedAt: null,
  simulated: false,
  stats: EMPTY_STATS,
  lastFix: null,
  lastSavedActivity: null,
  lowBatteryWarning: false,
  rainLockPreferred: false,
  recoverableRide: null,

  startRide(opts) {
    if (get().status !== 'idle') return false;
    const rideLocalId = uuidV4();
    const clientId = uuidV4();
    const startedAt = new Date().toISOString();
    tracker = new RideStatsTracker();
    storage().saveActiveRide({
      id: rideLocalId,
      clientId,
      mode: opts.mode,
      bikeId: opts.bikeId,
      eventId: opts.eventId ?? null,
      startedAt,
      simulated: opts.simulated ?? false,
      status: 'recording',
    });
    set({
      status: 'starting',
      rideLocalId,
      clientId,
      mode: opts.mode,
      bikeId: opts.bikeId,
      eventId: opts.eventId ?? null,
      startedAt,
      simulated: opts.simulated ?? false,
      stats: EMPTY_STATS,
      lastFix: null,
      lastSavedActivity: null,
      recoverableRide: null,
    });
    return true;
  },

  markRecording() {
    if (get().status !== 'starting') return false;
    set({ status: 'recording' });
    return true;
  },

  pauseRide() {
    const s = get();
    if (s.status !== 'recording' || !s.rideLocalId) return false;
    tracker.setManualPaused(true);
    storage().updateActiveRideStatus(s.rideLocalId, 'paused');
    set({ status: 'paused' });
    return true;
  },

  resumeRide() {
    const s = get();
    if (s.status !== 'paused' || !s.rideLocalId) return false;
    tracker.setManualPaused(false);
    storage().updateActiveRideStatus(s.rideLocalId, 'recording');
    set({ status: 'recording' });
    return true;
  },

  stopRide() {
    const s = get();
    if ((s.status !== 'recording' && s.status !== 'paused' && s.status !== 'starting') || !s.rideLocalId || !s.clientId || !s.startedAt) {
      return null;
    }
    set({ status: 'stopping' });

    const points = storage().getPoints(s.rideLocalId);
    const simplified = simplifyPath(points, 5);
    const polyline = encodePolyline(simplified);
    const finalStats = tracker.snapshot();
    const endedAt = new Date().toISOString();

    ensureActivityQueueHandler();
    const payload: ActivitySavePayload = {
      client_id: s.clientId,
      bike_id: s.bikeId,
      event_id: s.eventId,
      mode: s.mode,
      started_at: s.startedAt,
      ended_at: endedAt,
      distance_m: finalStats.distanceM,
      moving_s: Math.round(finalStats.movingMs / 1000),
      avg_kmh: finalStats.avgKmh,
      max_kmh: finalStats.maxKmh,
      elev_gain_m: finalStats.elevGainM,
      polyline,
      simulated: s.simulated,
    };

    const queueItemId = queue.enqueue('activity.save', payload);
    const summary: LocalActivitySummary = {
      clientId: s.clientId,
      bikeId: s.bikeId,
      eventId: s.eventId,
      mode: s.mode,
      startedAt: s.startedAt,
      endedAt,
      distanceM: finalStats.distanceM,
      movingS: Math.round(finalStats.movingMs / 1000),
      avgKmh: finalStats.avgKmh,
      maxKmh: finalStats.maxKmh,
      elevGainM: finalStats.elevGainM,
      polyline,
      simulated: s.simulated,
      queueItemId,
    };

    storage().saveCompletedActivity(summary);
    // F7.5: the ride's points are removed below, so its analytics are worked out now and kept on the phone
    analyseAndKeep(s.clientId, points);
    // F5.4: remember where the ride ended, unless the rider turned it off or this was a simulated ride
    if (!s.simulated) {
      try {
        autoSaveParking(points[points.length - 1]);
      } catch {
        // parking is a convenience: never let it break saving a ride
      }
    }
    storage().clearActiveRide(s.rideLocalId);
    tracker = new RideStatsTracker();

    set({
      status: 'idle',
      rideLocalId: null,
      clientId: null,
      startedAt: null,
      stats: finalStats,
      lastSavedActivity: summary,
      recoverableRide: null,
    });
    return summary;
  },

  discardRide() {
    const s = get();
    const idToClear = s.rideLocalId ?? s.recoverableRide?.rideLocalId ?? null;
    if (idToClear) storage().clearActiveRide(idToClear);
    tracker = new RideStatsTracker();
    set({
      status: 'idle',
      rideLocalId: null,
      clientId: null,
      startedAt: null,
      stats: EMPTY_STATS,
      lastFix: null,
      recoverableRide: null,
    });
  },

  pushFix(fix) {
    const s = get();
    if (s.status === 'idle' || s.status === 'stopping' || !s.rideLocalId) return;
    if (s.status === 'starting') {
      set({ status: 'recording' });
    }
    const res = tracker.push(fix);
    if (!res.accepted) return;
    storage().appendPoint(s.rideLocalId, fix);
    set({ stats: tracker.snapshot(), lastFix: fix });
  },

  setLowBatteryWarning(low) {
    if (get().lowBatteryWarning !== low) set({ lowBatteryWarning: low });
  },

  setRainLockPreferred(preferred) {
    if (get().rainLockPreferred !== preferred) set({ rainLockPreferred: preferred });
  },

  checkRecoverableRide() {
    if (get().status !== 'idle') return false;
    const active = storage().getActiveRide();
    if (!active) {
      set({ recoverableRide: null });
      return false;
    }
    const pts = storage().getPoints(active.id);
    set({
      recoverableRide: {
        rideLocalId: active.id,
        startedAt: active.startedAt,
        pointCount: pts.length,
      },
    });
    return true;
  },

  recoverAndResume() {
    const active = storage().getActiveRide();
    if (!active) return false;
    const pts = storage().getPoints(active.id);
    tracker = new RideStatsTracker();
    for (const p of pts) tracker.push(p);
    tracker.setManualPaused(active.status === 'paused');
    set({
      status: active.status,
      rideLocalId: active.id,
      clientId: active.clientId,
      mode: active.mode,
      bikeId: active.bikeId,
      eventId: active.eventId,
      startedAt: active.startedAt,
      simulated: active.simulated,
      stats: tracker.snapshot(),
      lastFix: pts.at(-1) ?? null,
      recoverableRide: null,
    });
    return true;
  },

  resetForTests() {
    tracker = new RideStatsTracker();
    set({
      status: 'idle',
      rideLocalId: null,
      clientId: null,
      mode: 'solo',
      bikeId: null,
      eventId: null,
      startedAt: null,
      simulated: false,
      stats: EMPTY_STATS,
      lastFix: null,
      lastSavedActivity: null,
      lowBatteryWarning: false,
      recoverableRide: null,
    });
  },
}));

