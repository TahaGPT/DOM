import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleFanout, type FanoutDeps } from './handler.ts';

const EV = 'a1111111-1111-4111-8111-111111111111';
const U1 = 'b1111111-1111-4111-8111-111111111111';
const U2 = 'b2222222-2222-4222-8222-222222222222';

function deps(over: Partial<FanoutDeps> = {}) {
  const sent: { to: string; body: string }[] = [];
  const d: FanoutDeps = {
    userIdFor: async (a) => (a === 'Bearer host' ? 'host' : a === 'Bearer rider' ? 'rider' : null),
    getEvent: async () => ({ hostId: 'host', title: 'Murree run' }),
    getUpdates: async () => [{ id: U1, body: 'Meeting point moved to Shell' }],
    getAudience: async () => ['host', 'r1', 'r2'],
    tokensFor: async () => ['T1', 'T2', 'T1'],
    attendeeStatus: async (_e, ids) => ids.map((userId) => ({ userId, status: 'going', updatedAt: new Date(1_000_000).toISOString() })),
    displayName: async () => 'Ali',
    now: () => 1_000_000 + 30_000,
    send: async (m) => {
      sent.push(...m);
      return m.length;
    },
    ...over,
  };
  return { d, sent };
}
const post = (body: unknown, auth = 'Bearer host') =>
  new Request('http://x/push-fanout', { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('fans an update out to going/maybe riders once per device, never to the author', async () => {
  let audienceAsked: string[] = [];
  const { d, sent } = deps({ tokensFor: async (ids) => ((audienceAsked = ids), ['T1', 'T2', 'T1']) });
  const res = await handleFanout(post({ kind: 'event_update', eventId: EV, updateIds: [U1] }), d);
  assert.deepEqual(await res.json(), { sent: 2, devices: 2 });
  assert.deepEqual(audienceAsked, ['r1', 'r2']);
  assert.deepEqual(sent.map((m) => m.to), ['T1', 'T2']);
  assert.equal(sent[0]!.body, 'Meeting point moved to Shell');
});

test('only the host can notify riders; bad input is refused', async () => {
  const { d, sent } = deps();
  assert.equal((await handleFanout(post({ kind: 'event_update', eventId: EV, updateIds: [U1] }, 'Bearer rider'), d)).status, 403);
  assert.equal((await handleFanout(post({ kind: 'event_update', eventId: EV, updateIds: [U1] }, ''), d)).status, 401);
  assert.equal((await handleFanout(post({ kind: 'event_update', eventId: 'x', updateIds: [U1] }), d)).status, 400);
  assert.equal((await handleFanout(post({ kind: 'rsvp_decision', eventId: EV, userIds: [U2] }, 'Bearer rider'), d)).status, 403);
  assert.equal((await handleFanout(post({ kind: 'spam', eventId: EV, updateIds: [U2] }), d)).status, 400);
  assert.equal(sent.length, 0);
});

test('RSVP notices are only sent when the database agrees they are true', async () => {
  // promoted: only riders who really became "going" in the last 2 minutes
  const stale = deps({ attendeeStatus: async (_e, ids) => ids.map((userId) => ({ userId, status: 'going', updatedAt: new Date(0).toISOString() })) });
  assert.deepEqual(await (await handleFanout(post({ kind: 'rsvp_promoted', eventId: EV, userIds: [U2] }, 'Bearer rider'), stale.d)).json(), { sent: 0, devices: 0 });
  const fresh = deps();
  const r = (await (await handleFanout(post({ kind: 'rsvp_promoted', eventId: EV, userIds: [U2] }, 'Bearer rider'), fresh.d)).json()) as { sent: number };
  assert.ok(r.sent > 0);
  assert.match(fresh.sent[0]!.body, /seat opened/);

  // decision: host only, wording follows the real status
  const dec = deps({ attendeeStatus: async (_e, ids) => ids.map((userId) => ({ userId, status: 'waitlist', updatedAt: new Date().toISOString() })) });
  await handleFanout(post({ kind: 'rsvp_decision', eventId: EV, userIds: [U2] }), dec.d);
  assert.match(dec.sent[0]!.body, /waitlist/);

  // request: the caller must actually be pending; goes to the host
  const notPending = deps();
  assert.equal((await handleFanout(post({ kind: 'rsvp_request', eventId: EV }, 'Bearer rider'), notPending.d)).status, 403);
  let askedFor: string[] = [];
  const pending = deps({
    attendeeStatus: async (_e, ids) => ids.map((userId) => ({ userId, status: 'pending', updatedAt: new Date().toISOString() })),
    tokensFor: async (ids) => ((askedFor = ids), ['HOSTTOKEN']),
  });
  await handleFanout(post({ kind: 'rsvp_request', eventId: EV }, 'Bearer rider'), pending.d);
  assert.deepEqual(askedFor, ['host']);
  assert.match(pending.sent[0]!.body, /^Ali asked to join/);
});
