import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { arrivalMessage, handle, pktTime, type BeaconNotifyDeps, type ClaimedArrival } from './handler.ts';

const claimed = (over: Partial<ClaimedArrival> = {}): ClaimedArrival => ({ id: 'b1', riderName: 'Ali', destLabel: 'Naran', arrivedAt: '2026-12-10T10:36:00Z', recipients: [{ name: 'Mom', phone: '+923001234567' }, { name: 'Sara', phone: '+923007654321' }], ...over });
function deps(over: Partial<BeaconNotifyDeps> = {}) {
  let claims = [claimed()] as (ClaimedArrival | null)[];
  const sent: { to: string; body: string }[] = [];
  const scrubbed: string[] = [];
  const d: BeaconNotifyDeps & { sent: typeof sent; scrubbed: string[]; setClaims: (c: (ClaimedArrival | null)[]) => void } = {
    sent, scrubbed, setClaims: (c) => { claims = c; },
    getUserId: async () => 'u1',
    smsAvailable: () => true,
    claimArrival: async () => (claims.length ? claims.shift()! : null),
    sendSms: async (to, body) => { sent.push({ to, body }); return { ok: true }; },
    scrubRecipients: async (id) => { scrubbed.push(id); },
    ...over,
  };
  return d;
}
const post = async (d: BeaconNotifyDeps, body: unknown = { kind: 'arrived' }, method = 'POST') => {
  const r = await handle(new Request('https://x/f', { method, headers: { 'content-type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body) : undefined }), d);
  return { status: r.status, json: (await r.json()) as Record<string, any> };
};

describe('the message', () => {
  it('is factual, in Pakistan time', () => {
    assert.equal(arrivalMessage(claimed()), 'DOM: Ali reached Naran safely at 3:36 PM ✓');
    assert.equal(arrivalMessage(claimed({ destLabel: null })), 'DOM: Ali reached their destination safely at 3:36 PM ✓');
  });
  it('12-hour clock edge cases', () => {
    assert.equal(pktTime('2026-12-10T07:05:00Z'), '12:05 PM');
    assert.equal(pktTime('2026-12-10T19:00:00Z'), '12:00 AM');
    assert.equal(pktTime('2026-12-10T03:00:00Z'), '8:00 AM');
  });
});

describe('beacon-notify', () => {
  it('signed-out callers are refused before anything happens', async () => {
    const d = deps({ getUserId: async () => null });
    assert.equal((await post(d)).status, 401);
    assert.equal(d.sent.length, 0);
  });
  it('only POST, only { kind: "arrived" }', async () => {
    assert.equal((await post(deps(), {}, 'GET')).status, 405);
    assert.equal((await post(deps(), { kind: 'start' })).status, 400);
  });
  it('sends one text to each person, once, then removes their numbers', async () => {
    const d = deps();
    const r = await post(d);
    assert.deepEqual([r.json.sent, r.json.failed], [2, 0]);
    assert.deepEqual(d.sent.map((s) => s.to), ['+923001234567', '+923007654321']);
    assert.ok(d.sent.every((s) => s.body === 'DOM: Ali reached Naran safely at 3:36 PM ✓'));
    assert.deepEqual(d.scrubbed, ['b1']);
  });
  it('a retry or a second phone sends nothing more (the arrival was already claimed)', async () => {
    const d = deps();
    await post(d);
    const again = await post(d);
    assert.equal(again.json.already, true);
    assert.equal(d.sent.length, 2);
  });
  it('phone numbers never come back in the answer', async () => {
    const r = await post(deps());
    assert.ok(!JSON.stringify(r.json).includes('+92'));
  });
  it('one failed text is counted and named, the others still go', async () => {
    const d = deps({ sendSms: async (to) => ({ ok: !to.endsWith('4567') }) });
    const r = await post(d);
    assert.deepEqual([r.json.sent, r.json.failed], [1, 1]);
    assert.deepEqual(r.json.results, [{ name: 'Mom', ok: false }, { name: 'Sara', ok: true }]);
  });
  it('a thrown error from the SMS service counts as a failure, not a crash', async () => {
    const d = deps({ sendSms: async () => { throw new Error('network'); } });
    const r = await post(d);
    assert.equal(r.json.failed, 2);
  });
  it('with no SMS service set up nothing is claimed, so the app can send it from the rider\'s phone', async () => {
    const d = deps({ smsAvailable: () => false });
    const r = await post(d);
    assert.deepEqual([r.json.smsAvailable, r.json.sent], [false, 0]);
    assert.equal(d.sent.length, 0);
    // still claimable later
    d.smsAvailable = () => true;
    assert.equal((await post(d)).json.sent, 2);
  });
});
