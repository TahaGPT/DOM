/**
 * Real GPS (F1.7) — the only file allowed to import expo-location (ESLint enforces it).
 * Foreground watch at ~1 Hz. Background recording (task manager + Android foreground service) arrives with F2.1.
 */
import * as Location from 'expo-location';
import type { GpsFix } from '@dom/engine';
import type { StartSource } from '../hub';

export function toFix(l: Location.LocationObject): GpsFix {
  const c = l.coords;
  return {
    t: l.timestamp,
    lat: c.latitude,
    lng: c.longitude,
    speed: c.speed != null && c.speed >= 0 ? c.speed : -1,
    heading: c.heading != null && c.heading >= 0 ? c.heading : -1,
    acc: c.accuracy ?? -1,
    ...(c.altitude != null ? { alt: c.altitude } : {}),
  };
}

export const startRealLocation: StartSource<GpsFix> = (publish, setStatus) => {
  let cancelled = false;
  let sub: Location.LocationSubscription | null = null;
  (async () => {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (perm.status !== 'granted') return setStatus('permission-denied');
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
        (l) => publish(toFix(l)),
      );
      if (cancelled) sub.remove();
    } catch {
      if (!cancelled) setStatus('unavailable');
    }
  })();
  return () => {
    cancelled = true;
    sub?.remove();
  };
};
