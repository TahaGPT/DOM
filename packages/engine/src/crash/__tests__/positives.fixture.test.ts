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

test('positive fixture: simulated-lowside triggers at medium and high sensitivity', () => {
  const raw = readFileSync(
    path.join(import.meta.dirname, '..', '..', '..', 'fixtures', 'sensors', 'simulated-lowside.json'),
    'utf8',
  );
  const fixture = JSON.parse(raw) as SensorFixture;

  for (const sens of ['medium', 'high'] as const) {
    const events = runFixture(fixture, sens);
    const triggers = events.filter((e) => e.type === 'TRIGGER');
    assert.equal(triggers.length, 1, `expected TRIGGER at ${sens} sensitivity`);
  }
});

test('positive fixture: drop-on-padding-at-speed (7.5 g impact) triggers at low, medium, and high', () => {
  const g = generateSensors({
    seed: 201,
    seconds: 30,
    speedKmh: 35,
    event: { type: 'impact', atS: 10, peakG: 7.5, spinDps: 400 },
  });
  const fixture: SensorFixture = {
    kind: 'sensors',
    name: 'drop-on-padding-at-speed',
    description: 'Hard 7.5 g impact at 35 km/h',
    synthetic: true,
    expect: 'crash',
    ...g,
  };

  for (const sens of ['low', 'medium', 'high'] as const) {
    const events = runFixture(fixture, sens);
    const triggers = events.filter((e) => e.type === 'TRIGGER');
    assert.equal(triggers.length, 1, `expected TRIGGER at ${sens} sensitivity`);
  }
});

