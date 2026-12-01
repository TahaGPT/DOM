/**
 * Public API for location and motion (F1.7). Every feature uses ONLY these:
 *   useCurrentLocation()  latest GPS fix + status (starts the source while mounted)
 *   useLocationSource()   which source is active ('real' | 'replay') — e.g. to label a ride as simulated
 *   locationHub.subscribe(fn) / motionHub.subscribe(fn)  for non-React code (ride recorder, crash detector)
 * Replay sources are required lazily inside isSimAllowed() so production bundles never contain them.
 */
import { useEffect, useSyncExternalStore } from 'react';
import type { GpsFix, MotionSample } from '@dom/engine';
import { SensorHub, type HubSnapshot, type StartSource } from './hub';
import { getSim, onSimChange, setSim, useSim } from './simStore';
import { startRealLocation } from './sources/realLocation';
import { startRealMotion } from './sources/realMotion';

function pickLocation(): StartSource<GpsFix> {
  const cfg = getSim().location;
  // inline env check (not isSimAllowed()) so the minifier can delete this branch + its require in production
  if (process.env.EXPO_PUBLIC_APP_ENV !== 'prod' && cfg.mode === 'replay') {
    const { replayLocation } = require('./sources/replay') as typeof import('./sources/replay');
    return replayLocation(cfg.fixture, cfg.speed, cfg.loop);
  }
  if (process.env.EXPO_PUBLIC_APP_ENV !== 'prod' && cfg.mode === 'bot') {
    // "ride as bot N": the simulated convoy feeds this phone's position
    const { botLocation } = require('./sources/botLocation') as typeof import('./sources/botLocation');
    return botLocation;
  }
  return startRealLocation;
}

function pickMotion(): StartSource<MotionSample> {
  const cfg = getSim().motion;
  // inline env check (not isSimAllowed()) so the minifier can delete this branch + its require in production
  if (process.env.EXPO_PUBLIC_APP_ENV !== 'prod' && cfg.mode === 'replay') {
    const { replayMotion } = require('./sources/replay') as typeof import('./sources/replay');
    return replayMotion(cfg.fixture, () => setSim((s) => ({ ...s, motion: { mode: 'real' } })));
  }
  return startRealMotion;
}

export const locationHub = new SensorHub<GpsFix>(pickLocation);
export const motionHub = new SensorHub<MotionSample>(pickMotion);

onSimChange((next, prev) => {
  if (next.location !== prev.location) locationHub.restart();
  if (next.motion !== prev.motion) motionHub.restart();
});

function useHub<T>(hub: SensorHub<T>): HubSnapshot<T> {
  useEffect(() => hub.subscribe(() => {}), [hub]);
  return useSyncExternalStore(hub.watch, hub.snapshot, hub.snapshot);
}

export const useCurrentLocation = () => useHub(locationHub);
export const useCurrentMotion = () => useHub(motionHub);
export const useLocationSource = () => useSim().location.mode;
export const useMotionSource = () => useSim().motion.mode;
