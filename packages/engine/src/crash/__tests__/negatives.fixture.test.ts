import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { CrashDetector, type CrashDetectorEvent, type CrashSensitivity } from '../crashDetector.ts';
import { generateSensors } from '../../sim/generate.ts';
import type { SensorFixture } from '../../sim/types.ts';

function runFixture(fixture: SensorFixture, sensitivity: CrashSensitivity): CrashDetectorEvent[] {
  const det = new CrashDetector(sensitivity);
  const events: CrashDetectorEvent[] = [];
  det.subscribe((e) => events.push(e));
  det.setActive(true, true);

  let gi = 0;
  let mi = 0;
  while (gi < fixture.gps.length || mi < fixture.motion.length) {
    const nextG = fixture.gps[gi];
    const nextM = fixture.motion[mi];
    if (nextG && (!nextM || nextG.t <= nextM.t)) {
      det.pushGps(nextG);
      gi += 1;
    } else if (nextM) {
      det.pushMotion(nextM);
      mi += 1;
    }
  }
  return events;
}

function loadSensorFixture(name: string): SensorFixture {
  const raw = readFileSync(
    path.join(import.meta.dirname, '..', '..', '..', 'fixtures', 'sensors', `${name}.json`),
    'utf8',
  );
  return JSON.parse(raw) as SensorFixture;
}

test('negative fixture: pothole-hit produces 0 triggers across all sensitivities', () => {
  const fixture = loadSensorFixture('pothole-hit');
  for (const sens of ['low', 'medium', 'high'] as const) {
    const events = runFixture(fixture, sens);
    assert.equal(events.filter((e) => e.type === 'TRIGGER').length, 0);
  }
});

test('negative fixture: phone-dropped-parked produces 0 triggers across all sensitivities', () => {
  const fixture = loadSensorFixture('phone-dropped-parked');
  for (const sens of ['low', 'medium', 'high'] as const) {
    const events = runFixture(fixture, sens);
    assert.equal(events.filter((e) => e.type === 'TRIGGER').length, 0);
  }
});

test('negative fixture: speed-bump (2.5 g spike, speed stays 25 km/h) produces 0 triggers', () => {
  const g = generateSensors({
    seed: 202,
    seconds: 25,
    speedKmh: 25,
    event: { type: 'pothole', atS: 8, peakG: 2.5 },
  });
  const fixture: SensorFixture = {
    kind: 'sensors',
    name: 'speed-bump',
    description: 'Speed bump at 25 km/h',
    synthetic: true,
    expect: 'no-crash',
    ...g,
  };
  for (const sens of ['low', 'medium'] as const) {
    const events = runFixture(fixture, sens);
    assert.equal(events.filter((e) => e.type === 'TRIGGER').length, 0);
  }
});

test('negative fixture: rough-road-10min (continuous vibration, no impact) produces 0 triggers at medium & low', () => {
  const g = generateSensors({
    seed: 203,
    seconds: 120,
    speedKmh: 45,
    event: { type: 'pothole', atS: 60, peakG: 2.0 },
  });
  const fixture: SensorFixture = {
    kind: 'sensors',
    name: 'rough-road-10min',
    description: 'Continuous rough road vibration',
    synthetic: true,
    expect: 'no-crash',
    ...g,
  };
  for (const sens of ['low', 'medium'] as const) {
    const events = runFixture(fixture, sens);
    assert.equal(events.filter((e) => e.type === 'TRIGGER').length, 0);
  }
});

