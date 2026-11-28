import assert from 'node:assert/strict';
import test from 'node:test';
import { formatUpdatedAgo, isSignalLost } from '../staleness.ts';

test('staleness formats "Updated N s ago" under 60 s and switches to signal-lost after 60 s', () => {
  const now = Date.UTC(2026, 10, 29, 14, 36, 30);
  const fresh = formatUpdatedAgo(now - 12_000, now, 'en');
  assert.equal(fresh.signalLost, false);
  assert.equal(fresh.text, 'Updated 12 s ago');
  assert.equal(isSignalLost(now - 12_000, now), false);

  const stale = formatUpdatedAgo(now - 75_000, now, 'en');
  assert.equal(stale.signalLost, true);
  assert.match(stale.text, /Signal lost — last seen/);
  assert.equal(isSignalLost(now - 75_000, now), true);
});

