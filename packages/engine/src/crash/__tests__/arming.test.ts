import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CrashDetector } from '../crashDetector.ts';
import type { GpsFix, MotionSample } from '../../sim/types.ts';

const gps = (t: number, kmh: number): GpsFix => ({
  t,
  lat: 33.7,
  lng: 73.06,
  speed: kmh / 3.6,
  heading: 0,
  acc: 5,
});

const impact = (t: number): MotionSample => ({
  t,
  ax: 8,
  ay: 0,
  az: 1,
  rx: 0,
  ry: 0,
  rz: 0,
});

test('never arms at or below 20 km/h and ignores impacts while DISARMED', () => {
  const det = new CrashDetector('high');
  det.setActive(true, true);

  det.pushGps(gps(1000, 20));
  assert.equal(det.getState(), 'DISARMED');

  for (let t = 1020; t <= 1200; t += 20) det.pushMotion(impact(t));
  assert.equal(det.getState(), 'DISARMED');
});

test('arms above 20 km/h and disarms 10 s after dropping below 20 km/h', () => {
  const det = new CrashDetector('medium');
  det.setActive(true, true);

  det.pushGps(gps(1000, 25));
  assert.equal(det.getState(), 'ARMED');
  assert.equal(det.getSamplingHz(), 50);

  // Within 10 s window, still ARMED
  det.pushGps(gps(10_000, 10));
  assert.equal(det.getState(), 'ARMED');

  // Past 10 s since last > 20 km/h fix -> DISARMED (10 Hz sampling)
  det.pushGps(gps(11_500, 10));
  assert.equal(det.getState(), 'DISARMED');
  assert.equal(det.getSamplingHz(), 10);
});

