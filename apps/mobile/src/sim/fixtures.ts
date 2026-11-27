/**
 * Fixture registry (F1.7, dev builds only). Only ever required from inside an `isSimAllowed()` branch, so production
 * bundles contain neither this file nor the ~750 KB of JSON (verified by scripts/check-prod-bundle.mjs).
 */
import type { GpsFixture, SensorFixture } from '@dom/engine';

export const GPS_FIXTURES: Record<string, () => GpsFixture> = {
  'isb-murree-solo': () => require('@dom/engine/fixtures/gps/isb-murree-solo.json'),
  'city-commute': () => require('@dom/engine/fixtures/gps/city-commute.json'),
  'stop-and-go': () => require('@dom/engine/fixtures/gps/stop-and-go.json'),
  'tunnel-gps-loss': () => require('@dom/engine/fixtures/gps/tunnel-gps-loss.json'),
};

export const SENSOR_FIXTURES: Record<string, () => SensorFixture> = {
  'simulated-lowside': () => require('@dom/engine/fixtures/sensors/simulated-lowside.json'),
  'pothole-hit': () => require('@dom/engine/fixtures/sensors/pothole-hit.json'),
  'phone-dropped-parked': () => require('@dom/engine/fixtures/sensors/phone-dropped-parked.json'),
};
