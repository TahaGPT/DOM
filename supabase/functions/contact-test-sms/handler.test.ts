// Unit tests for contact-test-sms Edge Function (F1.5). Runs via `pnpm test:functions`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, DAILY_TEST_SMS_LIMIT, type Deps } from './handler.ts';

function fakeEnv() {
  const sentPayloads: { to: string; body: string }[] = [];
  const messages: { id: string; userId: string; providerSid: string; status: string }[] = [];

  const deps: Deps = {
    userIdFor: async (a) => (a === 'Bearer valid-u1' ? 'u1' : null),
    countTodayMessages: async (uid) => messages.filter((m) => m.userId === uid).length,
    getContact: async (uid, id) =>
      uid === 'u1' && id === 'c1' ? { id: 'c1', name: 'Ali', phoneE164: '+923001234567' } : null,
    getRiderName: async () => 'Humna',
    sendTwilioSms: async (to, body) => {
      sentPayloads.push({ to, body });
      return { sid: `SM_${sentPayloads.length}`, status: 'sending' };
    },
    recordTestMessage: async (entry) => {
      const id = `msg_${messages.length + 1}`;
      messages.push({ id, userId: entry.userId, providerSid: entry.providerSid, status: entry.status });
      return id;
    },
    updateMessageStatus: async (sid, status) => {
      const found = messages.find((m) => m.providerSid === sid);
      if (found) found.status = status;
    },
  };
  return { sentPayloads, messages, deps };
}

const post = (body: unknown, auth?: string) =>
  new Request('http://x/contact-test-sms', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(auth ? { Authorization: auth } : {}),
    },
    body: JSON.stringify(body),
  });

test('sends test SMS with preview text and records message', async () => {
  const { sentPayloads, messages, deps } = fakeEnv();
  const res = await handle(post({ contactId: 'c1' }, 'Bearer valid-u1'), deps);
  assert.equal(res.status, 200);
  const data = (await res.json()) as { sid: string; status: string; preview: string };
  assert.equal(data.status, 'sending');
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0]!.to, '+923001234567');
  assert.match(sentPayloads[0]!.body, /DOM ALERT \(Test\)/);
  assert.match(sentPayloads[0]!.body, /Humna/);
  assert.equal(messages.length, 1);
});

test('rejects the 4th call in a day with 429 rate_limit_exceeded', async () => {
  const { sentPayloads, deps } = fakeEnv();
  for (let i = 0; i < DAILY_TEST_SMS_LIMIT; i++) {
    const r = await handle(post({ contactId: 'c1' }, 'Bearer valid-u1'), deps);
    assert.equal(r.status, 200);
  }
  const fourth = await handle(post({ contactId: 'c1' }, 'Bearer valid-u1'), deps);
  assert.equal(fourth.status, 429);
  const err = (await fourth.json()) as { error: string };
  assert.equal(err.error, 'rate_limit_exceeded');
  assert.equal(sentPayloads.length, DAILY_TEST_SMS_LIMIT);
});

test('rejects unauthenticated callers and missing contacts', async () => {
  const { deps } = fakeEnv();
  assert.equal((await handle(post({ contactId: 'c1' }), deps)).status, 401);
  assert.equal((await handle(post({ contactId: 'unknown' }, 'Bearer valid-u1'), deps)).status, 404);
});

test('status callback updates delivery status', async () => {
  const { messages, deps } = fakeEnv();
  await handle(post({ contactId: 'c1' }, 'Bearer valid-u1'), deps);
  assert.equal(messages[0]!.status, 'sending');

  const form = new FormData();
  form.set('MessageSid', 'SM_1');
  form.set('MessageStatus', 'delivered');
  const signed = { ...deps, verifyCallback: async () => ({ MessageSid: 'SM_1', MessageStatus: 'delivered' }) };
  const unsigned = { ...deps, verifyCallback: async () => null };
  const forged = await handle(new Request('http://x/contact-test-sms?callback=1', { method: 'POST', body: form }), unsigned);
  assert.equal(forged.status, 403, 'unsigned callbacks are rejected');
  assert.equal(messages[0]!.status, 'sending');
  const cbReq = new Request('http://x/contact-test-sms?callback=1', { method: 'POST', body: form });
  const cbRes = await handle(cbReq, signed);
  assert.equal(cbRes.status, 200);
  assert.equal(messages[0]!.status, 'delivered');
});

