import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CrashDetector, type CrashDetectorEvent } from '../crashDetector.ts';
import type { GpsFix, MotionSample } from '../../sim/types.ts';

const gps = (t: number, kmh: number): GpsFix => ({
  t,
  lat: 33.7,
  lng: 73.06,
  speed: kmh / 3.6,
  heading: 0,
  acc: 5,
});

const still = (t: number): MotionSample => ({ t, ax: 0, ay: 0, az: 1, rx: 0, ry: 0, rz: 0 });
const impact = (t: number): MotionSample => ({ t, ax: 6.5, ay: 0, az: 1, rx: 0, ry: 0, rz: 0 });

function enterDecel(det: CrashDetector): void {
  det.setActive(true, true);
  det.pushGps(gps(0, 45));
  for (let t = 20; t <= 400; t += 20) det.pushMotion(still(t));
  for (let t = 420; t <= 480; t += 20) det.pushMotion(impact(t));
  det.pushGps(gps(1500, 1));
  assert.equal(det.getState(), 'DECEL');
}

test('screen touch during DECEL aborts with reason "touch"', () => {
  const det = new CrashDetector('medium');
  const events: CrashDetectorEvent[] = [];
  det.subscribe((e) => events.push(e));
  enterDecel(det);

  det.recordTouch(2000);
  assert.equal(det.getState(), 'ARMED');
  const abort = events.find((e) => e.type === 'ABORT');
  assert.ok(abort && abort.type === 'ABORT');
  assert.equal(abort.reason, 'touch');
});

test('movement > 10 km/h during DECEL aborts with reason "moving"', () => {
  const det = new CrashDetector('medium');
  const events: CrashDetectorEvent[] = [];
  det.subscribe((e) => events.push(e));
  enterDecel(det);

  det.pushGps(gps(3000, 15));
  assert.equal(det.getState(), 'ARMED');
  const abort = events.find((e) => e.type === 'ABORT');
  assert.ok(abort && abort.type === 'ABORT');
  assert.equal(abort.reason, 'moving');
});

