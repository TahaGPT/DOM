/**
 * RideLocationBridge — invisible component rendered in _layout.tsx.
 * Bridges the ride store (React context) with the background location task
 * and battery events (which cannot access hooks directly).
 *
 * HCI note: battery warning is raised here so the PreRideSheet and HUD
 * can display it without each managing their own listener.
 */
import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Battery from 'expo-battery';
import { useRideStore } from '@/features/ride/rideStore';
import { startLocationTask, stopLocationTask } from '@/features/ride/locationTask';
import { locationHub } from '@/sim/sensors';

export function RideLocationBridge() {
  const status = useRideStore((s) => s.status);
  const setLowBatteryWarning = useRideStore((s) => s.setLowBatteryWarning);

  // Battery monitoring — always on while app is running
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Battery.getBatteryLevelAsync()
      .then((level) => setLowBatteryWarning(level < 0.15))
      .catch(() => {});
    const sub = Battery.addBatteryLevelListener(({ batteryLevel }) =>
      setLowBatteryWarning(batteryLevel < 0.15),
    );
    return () => sub.remove();
  }, [setLowBatteryWarning]);

  // Subscribe to sensor hub (covers simulated replay fixes in dev + foreground hub updates)
  useEffect(() => {
    if (status === 'recording' || status === 'starting') {
      return locationHub.subscribe((fix) => useRideStore.getState().pushFix(fix));
    }
    return undefined;
  }, [status]);

  // Sync location task mode with ride status
  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (status === 'recording' || status === 'starting') {
      void startLocationTask('moving');
    } else if (status === 'paused') {
      void startLocationTask('paused');
    } else if (status === 'idle' || status === 'stopping') {
      void stopLocationTask();
    }
  }, [status]);

  return null;
}

