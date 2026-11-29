import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { handleHelpDispatch, buildHelpSms, type HelpDispatchDeps, type CircleContact } from './handler.ts';

const C1 = 'c1111111-1111-4111-8111-111111111111';
const C2 = 'c2222222-2222-4222-8222-222222222222';
const STRANGER = 'c9999999-9999-4999-8999-999999999999';
const CLIENT = 'd1111111-1111-4111-8111-111111111111';
const REQ = 'e1111111-1111-4111-8111-111111111111';

function req(body: unknown, search: Record<string, string> = {}, authorization = 'Bearer tok', headers: Record<string, string> = {}) {
  const url = new URL('http://localhost/help-dispatch');
  for (const [k, v] of Object.entries(search)) url.searchParams.set(k, v);
  return new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization, ...headers },
    body: body === null ? undefined : JSON.stringify(body),
  });
}

function harness(over: Partial<HelpDispatchDeps> = {}) {
  const circle: CircleContact[] = [
    { id: C1, name: 'Bilal', phoneE164: '+923001111111', smsEnabled: true },
    { id: C2, name: 'Sara', phoneE164: '+923002222222', smsEnabled: true },
  ];
  const sms: { to: string; body: string }[] = [];
  const pushes: string[][] = [];
  const closed: { uid: string; id: string; status: string }[] = [];
  const deps: HelpDispatchDeps = {
    newId: () => REQ,
    smsAvailable: true,
    smsPrefix: '[TEST] ',
    verifyCallback: async (r) => (r.headers.get('X-Twilio-Signature') === 'ok' ? { MessageSid: 'SM1', MessageStatus: 'delivered' } : null),
    userIdFor: async (a) => (a === 'Bearer tok' ? 'rider' : null),
    getRiderProfile: async () => ({ name: 'Ahmed', language: 'en' }),
    getCircleContacts: async (_uid, ids) => circle.filter((c) => ids.includes(c.id)),
    pushTokensForPhones: async () => ({ '+923002222222': ['ExponentPushToken[sara]'] }),
    findRequest: async () => null,
    createRequest: async (row) => ({ id: row.id }),
    listRecipients: async () => [],
    createRecipient: async (row) => ({ id: `rec-${row.contact_id}` }),
    updateRecipientStatus: async () => {},
    updateRecipientStatusBySid: async () => {},
    closeRequest: async (uid, id, status) => {
      closed.push({ uid, id, status });
      return uid === 'rider';
    },
    sendPush: async (tokens) => {
      pushes.push(tokens);
      return true;
    },
    sendSms: async (to, body) => {
      sms.push({ to, body });
      return { sid: 'SM1', ok: true };
    },
    ...over,
  };
  return { deps, sms, pushes, closed };
}

describe('help-dispatch', () => {
  it('sends to the rider’s own circle: DOM users by push, others by SMS; returns per-person status', async () => {
    const h = harness();
    const res = await handleHelpDispatch(req({ clientId: CLIENT, problem: 'puncture', lat: 33.6, lng: 73.1, contactIds: [C1, C2] }), h.deps);
    assert.equal(res.status, 200);
    const out = (await res.json()) as { requestId: string; recipients: { contactId: string; channel: string; status: string }[] };
    assert.equal(out.requestId, REQ);
    assert.deepEqual(out.recipients.map((r) => [r.contactId, r.channel, r.status]), [[C1, 'sms', 'sent'], [C2, 'push', 'sent']]);
    assert.equal(h.sms.length, 1);
    assert.equal(h.sms[0]!.to, '+923001111111');
    assert.match(h.sms[0]!.body, /^\[TEST\] DOM: Ahmed has stopped: Puncture\. Location: https:\/\/maps\.google\.com\/\?q=33\.60000,73\.10000$/);
    assert.deepEqual(h.pushes, [['ExponentPushToken[sara]']]);
  });

  it('never texts numbers supplied by the client: unknown contact ids and phone fields are ignored', async () => {
    const h = harness();
    const res = await handleHelpDispatch(
      req({ clientId: CLIENT, problem: 'fuel', recipients: [{ contactId: STRANGER, phoneE164: '+15555550123', smsEnabled: true }] }),
      h.deps,
    );
    assert.equal(res.status, 400);
    assert.equal(h.sms.length, 0);
  });

  it('is idempotent on clientId', async () => {
    const h = harness({ findRequest: async () => ({ id: 'existing' }) });
    const res = await handleHelpDispatch(req({ clientId: CLIENT, problem: 'fuel', contactIds: [C1] }), h.deps);
    const out = (await res.json()) as { requestId: string; idempotent: boolean };
    assert.deepEqual([out.requestId, out.idempotent], ['existing', true]);
    assert.equal(h.sms.length, 0);
  });

  it('no SMS provider or a failed send → the person is handed to the phone’s SMS app, never shown as sent', async () => {
    const h = harness({ smsAvailable: false, pushTokensForPhones: async () => ({}) });
    const out = (await (await handleHelpDispatch(req({ clientId: CLIENT, problem: 'lost', contactIds: [C1] }), h.deps)).json()) as {
      recipients: { status: string; channel: string }[];
      composerRecipients: { phoneE164: string }[];
    };
    assert.deepEqual(out.recipients[0], { contactId: C1, name: 'Bilal', channel: 'composer', status: 'sending' });
    assert.deepEqual(out.composerRecipients, [{ name: 'Bilal', phoneE164: '+923001111111' }]);

    const h2 = harness({ sendSms: async () => ({ sid: null, ok: false }), pushTokensForPhones: async () => ({}) });
    const out2 = (await (await handleHelpDispatch(req({ clientId: CLIENT, problem: 'lost', contactIds: [C1] }), h2.deps)).json()) as {
      recipients: { status: string }[];
      composerRecipients: unknown[];
    };
    assert.equal(out2.recipients[0]!.status, 'failed');
    assert.equal(out2.composerRecipients.length, 1);
  });

  it('closing is limited to the rider’s own request', async () => {
    const h = harness();
    const ok = await handleHelpDispatch(req(null, { action: 'close', requestId: REQ, status: 'moving' }), h.deps);
    assert.equal(ok.status, 200);
    assert.deepEqual(h.closed[0], { uid: 'rider', id: REQ, status: 'moving' });
    const h2 = harness({ closeRequest: async () => false });
    assert.equal((await handleHelpDispatch(req(null, { action: 'close', requestId: REQ, status: 'moving' }), h2.deps)).status, 404);
    assert.equal((await handleHelpDispatch(req(null, { action: 'close', requestId: 'x', status: 'moving' }), h2.deps)).status, 400);
  });

  it('rejects unsigned delivery callbacks, missing auth, bad input and >5 recipients', async () => {
    const h = harness();
    assert.equal((await handleHelpDispatch(req(null, { action: 'twilio_callback' }), h.deps)).status, 403);
    assert.equal((await handleHelpDispatch(req(null, { action: 'twilio_callback' }, '', { 'X-Twilio-Signature': 'ok' }), h.deps)).status, 200);
    assert.equal((await handleHelpDispatch(req({ clientId: CLIENT, problem: 'fuel', contactIds: [C1] }, {}, ''), h.deps)).status, 401);
    assert.equal((await handleHelpDispatch(req({ clientId: 'nope', problem: 'fuel', contactIds: [C1] }), h.deps)).status, 400);
    assert.equal((await handleHelpDispatch(req({ clientId: CLIENT, problem: 'flood', contactIds: [C1] }), h.deps)).status, 400);
    const six = Array.from({ length: 6 }, (_, i) => `c${i}111111-1111-4111-8111-111111111111`);
    assert.equal((await handleHelpDispatch(req({ clientId: CLIENT, problem: 'fuel', contactIds: six }), h.deps)).status, 400);
  });

  it('Urdu riders get a Roman-Urdu SMS with their note', () => {
    assert.equal(
      buildHelpSms({ name: 'Ali', problem: 'fuel', note: 'near Rawat', lat: null, lng: null, lang: 'ur' }),
      'DOM: Ali ruk gaye hain: Petrol khatam. "near Rawat"',
    );
  });
});
