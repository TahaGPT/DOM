import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleFanout, type FanoutDeps } from './handler.ts';

const EV = 'a1111111-1111-4111-8111-111111111111';
const U1 = 'b1111111-1111-4111-8111-111111111111';
const LEAD = 'b3333333-3333-4333-8333-333333333333';
const SWEEP = 'b4444444-4444-4444-8444-444444444444';
const U2 = 'b2222222-2222-4222-8222-222222222222';

function deps(over: Partial<FanoutDeps> = {}) {
  const sent: { to: string; body: string }[] = [];
  const d: FanoutDeps = {
    userIdFor: async (a) => (a === 'Bearer host' ? 'host' : a === 'Bearer rider' ? 'rider' : a === 'Bearer lead' ? LEAD : a === 'Bearer sweep' ? SWEEP : null),
    getEvent: async () => ({ hostId: 'host', title: 'Murree run' }),
    getUpdates: async () => [{ id: U1, body: 'Meeting point moved to Shell' }],
    getAudience: async () => ['host', 'r1', 'r2'],
    tokensFor: async () => ['T1', 'T2', 'T1'],
    checkedIn: async () => ['host', 'r1'],
    sharingMembers: async () => [{ userId: 'host', role: 'rider' }, { userId: LEAD, role: 'lead' }, { userId: SWEEP, role: 'sweep' }, { userId: U2, role: 'rider' }],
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

test('ride_started: host only, only once live, only to checked-in riders', async () => {
  const live = { getEvent: async () => ({ hostId: 'host', title: 'Murree run', status: 'live' }) };
  let asked: string[] = [];
  const ok = deps({ ...live, tokensFor: async (ids) => ((asked = ids), ['T9']) });
  await handleFanout(post({ kind: 'ride_started', eventId: EV }), ok.d);
  assert.deepEqual(asked, ['r1']);
  assert.match(ok.sent[0]!.body, /started/);
  assert.equal((await handleFanout(post({ kind: 'ride_started', eventId: EV }, 'Bearer rider'), deps(live).d)).status, 403);
  const early = deps({ getEvent: async () => ({ hostId: 'host', title: 'Murree run', status: 'published' }) });
  assert.equal((await handleFanout(post({ kind: 'ride_started', eventId: EV }), early.d)).status, 409);
  assert.equal(early.sent.length, 0);
});

test('convoy_alert: only the notifier can send, the words come from the server, and it is sent once', async () => {
  const live = { getEvent: async () => ({ hostId: 'host', title: 'Murree run', status: 'live' }) };
  let asked: string[] = [];
  const mk = () => deps({ ...live, tokensFor: async (ids) => ((asked = ids), ['T1']) });
  const a = mk();
  const send = (auth: string, state = 'behind', riderId = U2) => handleFanout(post({ kind: 'convoy_alert', eventId: EV, riderId, state, text: 'attacker text' }, auth), a.d);
  assert.equal((await send('Bearer rider')).status, 403); // not a sharer
  assert.equal((await send('Bearer sweep')).status, 403); // the Lead is sharing, so the Lead sends
  assert.equal((await send('Bearer lead', 'explode')).status, 400);
  assert.equal((await send('Bearer lead', 'behind', LEAD)).status, 400); // not about yourself
  const ok = (await (await send('Bearer lead')).json()) as { sent: number };
  assert.equal(ok.sent, 1);
  assert.deepEqual(asked, [U2]);
  assert.match(a.sent[0]!.body, /falling behind/);
  assert.ok(!a.sent[0]!.body.includes('attacker'));
  assert.equal(((await (await send('Bearer lead')).json()) as { duplicate?: boolean }).duplicate, true);
  const lost = (await (await send('Bearer lead', 'signal_lost')).json()) as { sent: number };
  assert.equal(lost.sent, 1);
  assert.deepEqual(asked.sort(), ['host', SWEEP].sort()); // leaders except the sender
  // no Lead sharing: the host takes over
  const noLead = deps({ ...live, sharingMembers: async () => [{ userId: 'host', role: 'rider' }, { userId: U2, role: 'rider' }] });
  const r = await handleFanout(post({ kind: 'convoy_alert', eventId: EV, riderId: U2, state: 'ahead' }, 'Bearer host'), noLead.d);
  assert.equal(r.status, 200);
  // a ride that is not live
  assert.equal((await handleFanout(post({ kind: 'convoy_alert', eventId: EV, riderId: U2, state: 'behind' }, 'Bearer lead'), deps().d)).status, 409);
});
