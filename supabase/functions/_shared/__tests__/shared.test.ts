import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLocalTime } from '../time.ts';
import { readServerEnv, liveTrackUrl } from '../env.ts';
import { twilioSignature, verifiedTwilioForm } from '../twilioSignature.ts';
import { createSmsSender, smsConfigured, mapDeliveryStatus } from '../sms.ts';
import { sendExpoPush } from '../push.ts';

test('SMS times are Pakistan time, not UTC', () => {
  assert.equal(formatLocalTime(Date.UTC(2026, 10, 29, 9, 14)), '14:14');
});

test('a non-prod backend never names 1122 and prefixes [TEST]; prod names 1122', () => {
  const env = (o: Record<string, string>) => readServerEnv((k) => o[k]);
  assert.deepEqual(env({}), { isProd: false, liveBaseUrl: null, emergencyNumber: null, smsPrefix: '[TEST] ' });
  assert.equal(env({ TEST_EMERGENCY_NUMBER: '+92 300 1112233' }).emergencyNumber, '+923001112233');
  assert.equal(env({ DOM_APP_ENV: 'prod' }).emergencyNumber, '1122');
  assert.equal(env({ DOM_APP_ENV: 'prod' }).smsPrefix, '');
  assert.equal(env({ LIVE_BASE_URL: 'https://dom-live.pages.dev/' }).liveBaseUrl, 'https://dom-live.pages.dev');
  assert.equal(env({ LIVE_BASE_URL: 'http://insecure.example' }).liveBaseUrl, null);
  assert.equal(liveTrackUrl('https://x.dev', 'ab c'), 'https://x.dev/?t=ab%20c');
});

test('Twilio signature matches Twilio’s documented example and forged callbacks are rejected', async () => {
  // Example from Twilio's security docs
  const sig = await twilioSignature('12345', 'https://mycompany.com/myapp.php?foo=1&bar=2', {
    CallSid: 'CA1234567890ABCDE', Caller: '+12349013030', Digits: '1234', From: '+12349013030', To: '+18005551212',
  });
  assert.equal(sig, '0/KCTR6DLpKmkAf8muzZqo1nDgQ=');
  const body = new URLSearchParams({ MessageSid: 'SM1', MessageStatus: 'delivered' });
  const url = 'https://p.supabase.co/functions/v1/sos-dispatch?callback=1';
  const good = await twilioSignature('tok', url, { MessageSid: 'SM1', MessageStatus: 'delivered' });
  const mk = (s?: string) => new Request(url, { method: 'POST', body, headers: s ? { 'X-Twilio-Signature': s } : {} });
  assert.deepEqual(await verifiedTwilioForm(mk(good), 'tok', url), { MessageSid: 'SM1', MessageStatus: 'delivered' });
  assert.equal(await verifiedTwilioForm(mk('forged'), 'tok', url), null);
  assert.equal(await verifiedTwilioForm(mk(), 'tok', url), null);
  assert.equal(await verifiedTwilioForm(mk(good), '', url), null);
});

test('SMS sender: unconfigured → failed (never a fake "delivered"); Twilio accepted → sending', async () => {
  const none = createSmsSender(() => undefined);
  assert.equal(smsConfigured(() => undefined), false);
  assert.deepEqual(await none('+923001234567', 'x'), { ok: false, sid: null, status: 'failed', error: 'sms_not_configured' });
  const env: Record<string, string> = { TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_FROM: '+1555' };
  let sentBody = '';
  const fake = (async (_u: string, init: RequestInit) => {
    sentBody = String(init.body);
    return new Response(JSON.stringify({ sid: 'SM9', status: 'queued' }), { status: 201 });
  }) as unknown as typeof fetch;
  const tw = createSmsSender((k) => env[k], fake);
  assert.deepEqual(await tw('+923001234567', 'hi', { statusCallback: 'https://cb' }), { ok: true, sid: 'SM9', status: 'sending' });
  assert.match(sentBody, /StatusCallback=https%3A%2F%2Fcb/);
  const down = createSmsSender((k) => env[k], (async () => new Response('no', { status: 500 })) as unknown as typeof fetch);
  assert.equal((await down('+92', 'x')).status, 'failed');
  assert.equal(mapDeliveryStatus('undelivered'), 'failed');
});

test('push counts only tickets Expo accepted', async () => {
  const fake = (async () => new Response(JSON.stringify({ data: [{ status: 'ok' }, { status: 'error' }] }))) as unknown as typeof fetch;
  const r = await sendExpoPush([{ to: 'a', title: 't', body: 'b' }, { to: 'b', title: 't', body: 'b' }], fake);
  assert.deepEqual(r, { okCount: 1, results: [true, false] });
});
