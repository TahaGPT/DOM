import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CrashDetector, type CrashDetectorEvent } from '../crashDetector.ts';
import type { GpsFix, MotionSample } from '../../sim/types.ts';

function gps(t: number, kmh: number): GpsFix {
  return { t, lat: 33.7, lng: 73.06, speed: kmh / 3.6, heading: 0, acc: 5 };
}

function stillMotion(t: number): MotionSample {
  return { t, ax: 0, ay: 0, az: 1, rx: 0, ry: 0, rz: 0 };
}

function impactMotion(t: number, gx = 6.5): MotionSample {
  return { t, ax: gx, ay: 0, az: 1, rx: 0, ry: 0, rz: 0 };
}

test('transitions IDLE -> DISARMED -> ARMED -> IMPACT -> DECEL -> TRIGGER -> COOLDOWN', () => {
  const det = new CrashDetector('medium');
  const events: CrashDetectorEvent[] = [];
  det.subscribe((e) => events.push(e));

  assert.equal(det.getState(), 'IDLE');

  det.setActive(true, true);
  assert.equal(det.getState(), 'DISARMED');

  // Seed gravity filter at 1 g, then verify DISARMED ignores impacts
  det.pushMotion(stillMotion(-20));
  for (let t = 0; t <= 100; t += 20) det.pushMotion(impactMotion(t));
  assert.equal(det.getState(), 'DISARMED');

  // Speed > 20 km/h arms the detector
  det.pushGps(gps(1000, 40));
  assert.equal(det.getState(), 'ARMED');

  // Feed baseline 50 Hz motion
  for (let t = 1020; t <= 2000; t += 20) det.pushMotion(stillMotion(t));
  assert.equal(det.getState(), 'ARMED');

  // Feed 3-sample impact > 4.5 g
  for (let t = 2020; t <= 2080; t += 20) det.pushMotion(impactMotion(t, 6.0));
  assert.equal(det.getState(), 'IMPACT');

  // Decelerate to < 5 km/h within 5 s
  det.pushGps(gps(3500, 2));
  assert.equal(det.getState(), 'DECEL');

  // Stay still for 8 s (from t=3500 to t=11600)
  for (let t = 3520; t <= 11600; t += 20) {
    if (t % 1000 === 0) det.pushGps(gps(t, 0));
    det.pushMotion(stillMotion(t));
  }

  assert.equal(det.getState(), 'COOLDOWN');
  const trigger = events.find((e) => e.type === 'TRIGGER');
  assert.ok(trigger && trigger.type === 'TRIGGER');
  assert.equal(trigger.context.speedBefore, 40);
  assert.ok(trigger.context.peakG > 4.5);

  // Reset returns to DISARMED
  det.reset();
  assert.equal(det.getState(), 'DISARMED');
});

test('IMPACT aborts back to ARMED if speed stays > 5 km/h for 5 s', () => {
  const det = new CrashDetector('medium');
  const events: CrashDetectorEvent[] = [];
  det.subscribe((e) => events.push(e));

  det.setActive(true, true);
  det.pushGps(gps(0, 45));
  for (let t = 20; t <= 500; t += 20) det.pushMotion(stillMotion(t));
  for (let t = 520; t <= 580; t += 20) det.pushMotion(impactMotion(t, 6.0));
  assert.equal(det.getState(), 'IMPACT');

  // Speed stays 40 km/h past 5 s
  det.pushGps(gps(6000, 40));
  assert.equal(det.getState(), 'ARMED');
  const abort = events.find((e) => e.type === 'ABORT');
  assert.ok(abort && abort.type === 'ABORT');
  assert.equal(abort.reason, 'pothole_or_moving');
});
