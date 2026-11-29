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
  assert.equal((await handleFanout(post({ kind: 'spam', eventId: EV, updateIds: [U2] }), d)).status, 400);
  assert.equal(sent.length, 0);
});
