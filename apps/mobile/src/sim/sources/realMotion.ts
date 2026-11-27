/**
 * Real motion (F1.7) — the only file allowed to import expo-sensors (ESLint enforces it).
 * DeviceMotion at 50 Hz, converted to the fixture format: acceleration in g (gravity included), rotation in °/s.
 */
import { DeviceMotion, type DeviceMotionMeasurement } from 'expo-sensors';
import type { MotionSample } from '@dom/engine';
import type { StartSource } from '../hub';

const G = 9.80665;

export function toSample(m: DeviceMotionMeasurement, now = Date.now()): MotionSample {
  const a = m.accelerationIncludingGravity ?? { x: 0, y: 0, z: 0 };
  const r = m.rotationRate ?? { alpha: 0, beta: 0, gamma: 0 };
  return { t: now, ax: a.x / G, ay: a.y / G, az: a.z / G, rx: r.beta, ry: r.gamma, rz: r.alpha };
}

export const startRealMotion: StartSource<MotionSample> = (publish, setStatus) => {
  let cancelled = false;
  let sub: { remove: () => void } | null = null;
  (async () => {
    try {
      if (!(await DeviceMotion.isAvailableAsync())) return !cancelled && setStatus('unavailable');
      if (cancelled) return;
      DeviceMotion.setUpdateInterval(20);
      sub = DeviceMotion.addListener((m) => publish(toSample(m)));
    } catch {
      if (!cancelled) setStatus('unavailable');
    }
  })();
  return () => {
    cancelled = true;
    sub?.remove();
  };
};
