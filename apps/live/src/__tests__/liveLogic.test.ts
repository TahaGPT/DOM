import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseToken, readConfig, liveTrackEndpoint, pollDelayMs } from '../liveLogic.ts';

test('reads the token from ?t=, ?token= or an old path link', () => {
  assert.equal(parseToken('?t=abc123def456ghi789', '/'), 'abc123def456ghi789');
  assert.equal(parseToken('?token=xyz', '/'), 'xyz');
  assert.equal(parseToken('', '/l/0123456789abcdef0123'), '0123456789abcdef0123');
  assert.equal(parseToken('', '/index.html'), '');
});

test('config must name an https Supabase URL', () => {
  assert.equal(readConfig({}), null);
  assert.equal(readConfig({ DOM_CONFIG: { supabaseUrl: 'http://x' } }), null);
  const c = readConfig({ DOM_CONFIG: { supabaseUrl: 'https://p.supabase.co/', publishableKey: 'k', appEnv: 'prod' } })!;
  assert.equal(liveTrackEndpoint(c, 'a b'), 'https://p.supabase.co/functions/v1/live-track?token=a%20b');
  assert.equal(pollDelayMs(false), 10_000);
});
