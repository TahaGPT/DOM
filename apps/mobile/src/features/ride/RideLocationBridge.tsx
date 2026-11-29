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
import { useSim } from '@/sim/simStore';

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

  // One GPS source feeds the ride (review fix 2026-11-29: both used to, so a dev replay got real fixes mixed in):
  //   native + real GPS → the background location task (works with the screen off)
  //   simulated replay, or web → the sensor hub
  const simMode = useSim().location.mode;
  const useHub = Platform.OS === 'web' || simMode !== 'real';
  useEffect(() => {
    if (useHub && (status === 'recording' || status === 'starting')) {
      return locationHub.subscribe((fix) => useRideStore.getState().pushFix(fix));
    }
    return undefined;
  }, [status, useHub]);

  // Sync location task mode with ride status
  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (useHub) {
      void stopLocationTask();
      return;
    }
    if (status === 'recording' || status === 'starting') {
      void startLocationTask('moving');
    } else if (status === 'paused') {
      void startLocationTask('paused');
    } else if (status === 'idle' || status === 'stopping') {
      void stopLocationTask();
    }
  }, [status, useHub]);

  return null;
}

