/**
 * Runs a Family Beacon (F7.7): while a beacon is live it reports the rider's position (every 30 s moving, 120 s stationary,
 * to save battery), watches for arrival, and ends cleanly. It uses the same position source as the emergency link but is
 * independent of it: a beacon never raises an SOS, and an SOS never depends on a beacon.
 *
 * Ends when: the rider stops it; the rider arrives (within 300 m for 2 min); the time runs out; or the server says it is not live.
 * Honest limit: positions are sent while the app is running (open, or recording a ride), like the emergency link.
 */
import * as Battery from 'expo-battery';
import { locationHub } from '@/sim/sensors';
import type { GpsFix } from '@dom/engine';
import { startLivePublisher, type LivePoint, type LivePublisherDeps } from '@/features/safety/livePublisher';
import { createArrivalDetector } from './arrival';
import { markArrived, notifyArrived, ping, stopBeacon } from './api';
import { useBeacon } from './store';
import type { ActiveBeacon, NotifyResult } from './types';

export const BEACON_INTERVALS = { movingMs: 30_000, stationaryMs: 120_000, dbMs: 30_000, noFixMs: 5_000 };

export type FamilyDeps = {
  subscribeLocation: (fn: (fix: GpsFix) => void) => () => void;
  makePublisherDeps: (token: string, getPoint: () => LivePoint | null, onEnded: () => void) => LivePublisherDeps;
  markArrived: typeof markArrived;
  notifyArrived: typeof notifyArrived;
  /** called after arrival with what happened, so the app can say so (and offer the fallback) */
  onArrived: (a: ActiveBeacon, notify: NotifyResult | null) => void;
  now: () => number;
  /** pause between retries when there is no signal at the moment of arrival */
  wait: (ms: number) => Promise<void>;
};

export const ARRIVAL_RETRY_MS = 30_000;
export const ARRIVAL_RETRIES = 20;

export function defaultDeps(onArrived: FamilyDeps['onArrived']): FamilyDeps {
  return {
    subscribeLocation: locationHub.subscribe,
    makePublisherDeps: (token, getPoint, onEnded) => ({
      now: () => Date.now(),
      getPoint,
      async getBatteryPct() {
        try {
          const l = await Battery.getBatteryLevelAsync();
          return l >= 0 ? Math.round(l * 100) : null;
        } catch {
          return null;
        }
      },
      broadcast: async () => {}, // the page polls the server; no live channel for a beacon
      async upsertLastLocation(_t, payload) {
        const live = await ping(token, { lat: payload.lat, lng: payload.lng }, payload.battery, getPoint()?.speedKmh ?? 0);
        if (!live) onEnded();
      },
    }),
    markArrived,
    notifyArrived,
    onArrived,
    now: () => Date.now(),
    wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
}

export function startFamilyBeaconBinding(deps: FamilyDeps): () => void {
  let runningToken: string | null = null;
  let stopRun: (() => void) | null = null;
  let expiry: ReturnType<typeof setTimeout> | null = null;

  const end = () => {
    stopRun?.();
    stopRun = null;
    runningToken = null;
    if (expiry) clearTimeout(expiry);
    expiry = null;
  };

  const sync = () => {
    const a = useBeacon.getState().active;
    if ((a?.token ?? null) === runningToken) return;
    end();
    if (!a) return;
    runningToken = a.token;

    let latest: GpsFix | null = null;
    const detector = a.destination ? createArrivalDetector(a.destination) : null;
    let arriving = false;
    const unsub = deps.subscribeLocation((fix) => {
      latest = fix;
      if (detector && !arriving && detector.update({ lat: fix.lat, lng: fix.lng, ts: deps.now(), acc: fix.acc ?? null })) {
        arriving = true;
        void finishArrival(a);
      }
    });
    const getPoint = (): LivePoint | null => (latest ? { lat: latest.lat, lng: latest.lng, acc: latest.acc ?? null, speedKmh: Math.max(0, latest.speed) * 3.6 } : null);
    const pub = startLivePublisher(a.token, deps.makePublisherDeps(a.token, getPoint, () => { useBeacon.getState().clear(); }), BEACON_INTERVALS);
    stopRun = () => { pub.stop(); unsub(); };
    const left = Date.parse(a.expiresAt) - deps.now();
    expiry = setTimeout(() => { useBeacon.getState().clear(); }, Math.max(0, left));
  };

  async function finishArrival(a: ActiveBeacon) {
    // No signal at the moment of arrival is common in the mountains: keep trying (while this beacon is still the live one)
    // so the family is told as soon as the phone is back online. The server makes sure the message goes out only once.
    let arrived: { newly: boolean } | null = null;
    for (let i = 0; i < ARRIVAL_RETRIES && arrived === null; i++) {
      if (useBeacon.getState().active?.token !== a.token) return; // the rider stopped it, or started another
      try {
        arrived = await deps.markArrived();
      } catch {
        await deps.wait(ARRIVAL_RETRY_MS);
      }
    }
    let notify: NotifyResult | null = null;
    if (arrived?.newly) notify = await deps.notifyArrived().catch(() => null);
    if (useBeacon.getState().active?.token === a.token) useBeacon.getState().clear();
    deps.onArrived(a, notify);
  }

  sync();
  const unsubStore = useBeacon.subscribe(sync);
  return () => {
    unsubStore();
    end();
  };
}

/** The rider ends the beacon. The phone stops at once even with no signal; the server is told when it can be. */
export async function stopFamilyBeacon(): Promise<void> {
  useBeacon.getState().clear();
  try {
    await stopBeacon();
  } catch {
    // expires on its own at the end time at the latest
  }
}
