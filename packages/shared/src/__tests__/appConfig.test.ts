import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCrashDetectionFlag, CRASH_DETECTION_DEFAULT } from '../schemas/appConfig.ts';

test('accepts a valid crash-detection flag (as seeded in the migration)', () => {
  assert.deepEqual(parseCrashDetectionFlag({ enabled: true, sensitivityOverride: null }), { enabled: true, sensitivityOverride: null });
  assert.deepEqual(parseCrashDetectionFlag({ enabled: false, sensitivityOverride: 'low' }), { enabled: false, sensitivityOverride: 'low' });
});

test('malformed or missing server data falls back to the SAFE default (detection ON)', () => {
  for (const bad of [undefined, null, 'yes', { enabled: 'true' }, { enabled: true, sensitivityOverride: 'max' }]) {
    assert.deepEqual(parseCrashDetectionFlag(bad), CRASH_DETECTION_DEFAULT);
  }
});
