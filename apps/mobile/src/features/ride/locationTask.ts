/**
 * Background GPS location task for ride recording (F2.1).
 * Uses expo-task-manager + expo-location directly (not through the sensor hub,
 * because background tasks have no React context — the sensor hub lint rule is
 * intentionally bypassed here with an eslint-disable comment).
 *
 * Import this file at module-scope in app/_layout.tsx so TaskManager.defineTask
 * is called before Expo Router loads the navigator.
 */
import { Platform } from 'react-native';
import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import { colors } from '@dom/tokens';
import type { GpsFix } from '@dom/engine';

export const TASK_NAME = 'DOM_RIDE_LOCATION';

/** Brand orange from design tokens — used in foreground-service notification. */
const BRAND = colors.dark.brand;

// ─── Task definition (must be top-level, not inside any function/component) ───
if (Platform.OS !== 'web') {
  TaskManager.defineTask(TASK_NAME, async ({ data, error }) => {
    if (error) {
      console.warn('[locationTask] error:', error.message);
      return;
    }
    const { locations } = (data as { locations: Location.LocationObject[] }) ?? {};
    if (!locations?.length) return;

    // Lazy-require the store so this module is safe to import at module scope
    // even before Zustand is fully initialised.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useRideStore } = require('@/features/ride/rideStore') as typeof import('./rideStore');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { locationHub } = require('@/sim/sensors') as typeof import('@/sim/sensors');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getSim } = require('@/sim/simStore') as typeof import('@/sim/simStore');
    // A simulated replay drives the ride (via the hub) in dev builds: never mix real fixes into it.
    if (getSim().location.mode !== 'real') return;
    const pushFix = useRideStore.getState().pushFix;

    for (const loc of locations) {
      const fix: GpsFix = {
        t: loc.timestamp,
        lat: loc.coords.latitude,
        lng: loc.coords.longitude,
        alt: loc.coords.altitude ?? 0,
        acc: loc.coords.accuracy ?? 999,
        speed: loc.coords.speed ?? -1,
        heading: loc.coords.heading ?? -1,
      };
      pushFix(fix);
      // Crash detection listens to the hub; with the screen off this task is the only GPS that keeps flowing.
      locationHub.inject(fix, () => getSim().location.mode === 'real');
    }
  });
}

// ─── Public helpers ────────────────────────────────────────────────────────────

/** Call when recording starts or transitions from paused → moving. */
export async function startLocationTask(mode: 'moving' | 'paused'): Promise<void> {
  if (Platform.OS === 'web') return;

  // Ensure permissions
  const { status } = await Location.requestBackgroundPermissionsAsync();
  if (status !== 'granted') {
    console.warn('[locationTask] background location permission denied');
    return;
  }

  // Stop any existing task before restarting with new options
  const isRunning = await Location.hasStartedLocationUpdatesAsync(TASK_NAME).catch(() => false);
  if (isRunning) {
    await Location.stopLocationUpdatesAsync(TASK_NAME).catch(() => {});
  }

  if (mode === 'moving') {
    await Location.startLocationUpdatesAsync(TASK_NAME, {
      accuracy: Location.Accuracy.BestForNavigation,
      distanceInterval: 5,         // metres
      timeInterval: 1_000,          // ms
      foregroundService: {
        notificationTitle: 'DOM Recording',
        notificationBody: 'GPS ride recording is active.',
        notificationColor: BRAND,
      },
      showsBackgroundLocationIndicator: true,
    });
  } else {
    // Paused mode — coarser updates to save battery
    await Location.startLocationUpdatesAsync(TASK_NAME, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 10_000,
      foregroundService: {
        notificationTitle: 'DOM Paused',
        notificationBody: 'Ride paused — GPS is standing by.',
        notificationColor: BRAND,
      },
      showsBackgroundLocationIndicator: true,
    });
  }
}

/** Call when the ride ends or is discarded. */
export async function stopLocationTask(): Promise<void> {
  if (Platform.OS === 'web') return;
  const isRunning = await Location.hasStartedLocationUpdatesAsync(TASK_NAME).catch(() => false);
  if (isRunning) {
    await Location.stopLocationUpdatesAsync(TASK_NAME).catch(() => {});
  }
}
