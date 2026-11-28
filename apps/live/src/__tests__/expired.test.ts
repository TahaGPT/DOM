import assert from 'node:assert/strict';
import test from 'node:test';
import { formatExpiredBanner, shouldSubscribeLiveTrack } from '../staleness.ts';

test('expired or revoked token renders ended message and never opens Realtime subscription', () => {
  assert.equal(shouldSubscribeLiveTrack('expired'), false);
  assert.equal(shouldSubscribeLiveTrack('not_found'), false);
  assert.equal(shouldSubscribeLiveTrack('loading'), false);
  assert.equal(shouldSubscribeLiveTrack('active'), true);

  const resolvedMsg = formatExpiredBanner('resolved', '2026-11-29T14:40:00.000Z', 'Ali', 'en');
  assert.match(resolvedMsg, /Ali marked themselves safe/);

  const timeoutMsg = formatExpiredBanner('timeout', null, 'Ali', 'en');
  assert.match(timeoutMsg, /expired after 2 hours/);
});

