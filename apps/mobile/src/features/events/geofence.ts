/**
 * Auto check-in (F4.3). While the lobby is open, GPS fixes from the shared location hub (so the simulator works too)
 * are compared with the meeting point; within 150 m the rider is checked in. The server re-checks the distance.
 * Background geofencing (app closed) needs a development build and is not used yet; QR and the host's "Mark here"
 * cover that case.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { haversineMeters, type LatLng } from '@dom/engine/geo';
import { locationHub } from '@/sim/sensors';

export const GEOFENCE_RADIUS_M = 150;
export const MAX_ACCURACY_M = 100;
const RETRY_MS = 15_000;

export function shouldAutoCheckIn(fix: LatLng & { acc?: number | null }, meet: LatLng): boolean {
  if (fix.acc != null && fix.acc > MAX_ACCURACY_M) return false;
  return haversineMeters(fix, meet) <= GEOFENCE_RADIUS_M;
}

export type GeofenceState = { distanceM: number | null; position: LatLng | null; blocked: boolean };

/**
 * Watches the distance to the meeting point while `watching`; calls `onEnter` when inside and `armed`.
 * A failed attempt is retried (after 15 s) on a later fix.
 */
export function useGeofenceCheckIn(opts: { watching: boolean; armed: boolean; meet: LatLng | null; onEnter: (pos: LatLng) => Promise<void> }): GeofenceState {
  const { watching, armed, meet } = opts;
  const [state, setState] = useState<Omit<GeofenceState, 'blocked'>>({ distanceM: null, position: null });
  // "no position yet" and "location is off" are different things to tell the rider
  const status = useSyncExternalStore(locationHub.watch, () => locationHub.snapshot().status);
  const live = useRef(opts);
  useEffect(() => {
    live.current = opts;
  });
  const lastTry = useRef(0);
  const busy = useRef(false);
  const lat = meet?.lat;
  const lng = meet?.lng;

  useEffect(() => {
    if (!watching || lat === undefined || lng === undefined) return;
    const target = { lat, lng };
    return locationHub.subscribe((fix) => {
      const pos = { lat: fix.lat, lng: fix.lng };
      setState({ distanceM: haversineMeters(pos, target), position: pos });
      if (!live.current.armed || busy.current || Date.now() - lastTry.current < RETRY_MS) return;
      if (!shouldAutoCheckIn(fix, target)) return;
      busy.current = true;
      lastTry.current = Date.now();
      void live.current
        .onEnter(pos)
        .catch(() => {})
        .finally(() => {
          busy.current = false;
        });
    });
  }, [watching, armed, lat, lng]);

  return { ...state, blocked: status === 'permission-denied' || status === 'unavailable' };
}
