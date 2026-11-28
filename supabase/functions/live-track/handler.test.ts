import assert from 'node:assert/strict';
import test from 'node:test';
import { handle, type LiveTrackDeps, type LiveTrackRow } from './handler.ts';

function makeHarness(override: Partial<LiveTrackRow> = {}) {
  const fixedNow = Date.UTC(2026, 10, 29, 10, 0, 0);
  let track: LiveTrackRow | null = {
    id: 'lt-1',
    incidentId: 'inc-1',
    userId: 'user-1',
    token: 'tok_valid_22chars_1234',
    expiresAt: new Date(fixedNow + 2 * 3600_000).toISOString(),
    stoppedAt: null,
    lastLat: 33.6844,
    lastLng: 73.0479,
    lastBattery: 41,
    lastSeenAt: new Date(fixedNow - 12_000).toISOString(),
    seenAt: null,
    replyStatus: null,
    ...override,
  };
  const actions: { kind: string; targetLabel: string; detail?: string | null }[] = [];
  let seenCalls = 0;

  const deps: LiveTrackDeps = {
    now: () => fixedNow,
    getTrackByToken: async (tok) => (track && track.token === tok ? track : null),
    getRiderSummary: async () => ({ displayName: 'Ali Khan', phone: '+923001112233' }),
    markSeenOnce: async (_tok, iso) => {
      seenCalls += 1;
      if (track) track.seenAt = iso;
    },
    recordReply: async (_tok, reply) => {
      if (track) track.replyStatus = reply;
    },
    insertIncidentAction: async (row) => {
      actions.push({ kind: row.kind, targetLabel: row.targetLabel, detail: row.detail });
    },
    signRealtimeJwt: async (ch) => `jwt_for_${ch}`,
  };

  return { deps, actions, getSeenCalls: () => seenCalls, clearTrack: () => { track = null; } };
}

test('live-track GET valid token returns scoped JWT and records seen_at exactly once', async () => {
  const { deps, actions, getSeenCalls } = makeHarness();
  const req = () => new Request('https://example.supabase.co/functions/v1/live-track?token=tok_valid_22chars_1234');

  const res1 = await handle(req(), deps);
  assert.equal(res1.status, 200);
  const body1 = (await res1.json()) as { channel: string; realtimeJwt: string; seenAt: string; displayName: string };
  assert.equal(body1.channel, 'live:tok_valid_22chars_1234');
  assert.equal(body1.realtimeJwt, 'jwt_for_live:tok_valid_22chars_1234');
  assert.equal(body1.displayName, 'Ali Khan');
  assert.equal(getSeenCalls(), 1);
  assert.equal(actions.length, 1);

  // Second open must not re-record seen_at
  const res2 = await handle(req(), deps);
  assert.equal(res2.status, 200);
  assert.equal(getSeenCalls(), 1);
  assert.equal(actions.length, 1);
});

test('live-track returns 410 for expired/stopped token and 404 for unknown token', async () => {
  const expiredHarness = makeHarness({
    expiresAt: new Date(Date.UTC(2026, 10, 29, 9, 0, 0)).toISOString(),
  });
  const expiredRes = await handle(
    new Request('https://example.supabase.co/functions/v1/live-track?token=tok_valid_22chars_1234'),
    expiredHarness.deps,
  );
  assert.equal(expiredRes.status, 410);

  const stoppedHarness = makeHarness({
    stoppedAt: new Date(Date.UTC(2026, 10, 29, 9, 50, 0)).toISOString(),
  });
  const stoppedRes = await handle(
    new Request('https://example.supabase.co/functions/v1/live-track?token=tok_valid_22chars_1234'),
    stoppedHarness.deps,
  );
  assert.equal(stoppedRes.status, 410);

  const missingRes = await handle(
    new Request('https://example.supabase.co/functions/v1/live-track?token=random_unknown'),
    expiredHarness.deps,
  );
  assert.equal(missingRes.status, 404);
});

test('live-track POST records contact reply and inserts incident_action', async () => {
  const { deps, actions } = makeHarness();
  const res = await handle(
    new Request('https://example.supabase.co/functions/v1/live-track?token=tok_valid_22chars_1234', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reply: 'on_my_way' }),
    }),
    deps,
  );
  assert.equal(res.status, 200);
  assert.equal(actions.length, 1);
  assert.equal(actions[0]?.kind, 'reply');
  assert.equal(actions[0]?.detail, 'on_my_way');
});

