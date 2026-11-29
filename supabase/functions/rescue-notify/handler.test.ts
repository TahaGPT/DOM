import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRescueSmsBody,
  handleRescueNotify,
  MAX_NOTIFICATIONS_PER_HOUR,
  type RescueNotifyDeps,
  type RescueTagRecord,
} from './handler.ts';

function makeTag(overrides: Partial<RescueTagRecord> = {}): RescueTagRecord {
  return {
    id: 'tag-1',
    riderId: 'rider-1',
    firstName: 'Ali',
    active: true,
    revokedAt: null,
    contacts: [
      { id: 'c1', name: 'Ammi', phoneE164: '+923001111111' },
      { id: 'c2', name: 'Abbu', phoneE164: '+923002222222' },
    ],
    ...overrides,
  };
}

function makeDeps(overrides: Partial<RescueNotifyDeps> = {}): RescueNotifyDeps {
  return {
    now: () => Date.parse('2026-11-29T13:10:00.000Z'), // 18:10 in Pakistan (UTC+5)
    findTagByToken: async (tok) => (tok === 'rt_valid_token_22chars' ? makeTag() : null),
    countRecentNotifications: async () => 0,
    recordNotifiedScan: async () => {},
    sendSms: async () => ({ sid: 'SM1', ok: true }),
    ...overrides,
  };
}

function makeRequest(body: unknown, method = 'POST'): Request {
  return new Request('http://localhost/rescue-notify', {
    method,
    headers: { 'content-type': 'application/json' },
    body: body !== null ? JSON.stringify(body) : undefined,
  });
}

describe('rescue-notify handler (F3.8)', () => {
  it('formats SMS template with map link and HH:MM timestamp', () => {
    const msg = buildRescueSmsBody({
      firstName: 'Ali',
      lat: 33.6844,
      lng: 73.0479,
      timeStr: '18:10',
      lang: 'en',
    });
    assert.equal(
      msg,
      "Someone scanned Ali's DOM rescue tag near https://maps.google.com/?q=33.6844,73.0479 at 18:10",
    );
  });

  it('falls back cleanly when coordinates are omitted', () => {
    const msg = buildRescueSmsBody({
      firstName: 'Ali',
      lat: null,
      lng: null,
      timeStr: '18:10',
      lang: 'en',
    });
    assert.equal(msg, "Someone scanned Ali's DOM rescue tag near an unknown location at 18:10");
  });

  it('sends SMS to all chosen contacts and records notified scan', async () => {
    const sent: Array<{ to: string; body: string }> = [];
    let recordedTagId = '';
    const deps = makeDeps({
      sendSms: async (to, body) => {
        sent.push({ to, body });
        return { sid: 'SM1', ok: true };
      },
      recordNotifiedScan: async (tagId) => {
        recordedTagId = tagId;
      },
    });

    const res = await handleRescueNotify(
      makeRequest({ token: 'rt_valid_token_22chars', lat: 33.6844, lng: 73.0479 }),
      deps,
    );
    assert.equal(res.status, 200);
    const json = (await res.json()) as { ok: boolean; sentCount: number };
    assert.equal(json.ok, true);
    assert.equal(json.sentCount, 2);
    assert.equal(sent.length, 2);
    assert.equal(recordedTagId, 'tag-1');
    assert.match(sent[0].body, /Someone scanned Ali's DOM rescue tag near https:\/\/maps\.google\.com\/\?q=33\.6844,73\.0479 at 18:10/);
  });

  it('returns 404 for unknown, inactive, or revoked tag', async () => {
    const unknown = await handleRescueNotify(
      makeRequest({ token: 'unknown_token' }),
      makeDeps(),
    );
    assert.equal(unknown.status, 404);

    const inactive = await handleRescueNotify(
      makeRequest({ token: 'rt_valid_token_22chars' }),
      makeDeps({ findTagByToken: async () => makeTag({ active: false }) }),
    );
    assert.equal(inactive.status, 404);

    const revoked = await handleRescueNotify(
      makeRequest({ token: 'rt_valid_token_22chars' }),
      makeDeps({ findTagByToken: async () => makeTag({ revokedAt: '2026-11-29T17:00:00Z' }) }),
    );
    assert.equal(revoked.status, 404);
  });

  it('enforces rate limit of 3 notifications per tag per hour', async () => {
    const res = await handleRescueNotify(
      makeRequest({ token: 'rt_valid_token_22chars', lat: 33.6, lng: 73.0 }),
      makeDeps({ countRecentNotifications: async () => MAX_NOTIFICATIONS_PER_HOUR }),
    );
    assert.equal(res.status, 429);
  });
});


it('rescue-notify reports ok=false when no SMS could be sent, and prints Pakistan time', async () => {
  const { formatRescueTime, handleRescueNotify } = await import('./handler.ts');
  assert.equal(formatRescueTime(Date.parse('2026-11-29T13:10:00.000Z')), '18:10');
  const res = await handleRescueNotify(
    new Request('http://x/rescue-notify', { method: 'POST', body: JSON.stringify({ token: 'tok', lat: 33.6, lng: 73 }) }),
    {
      findTagByToken: async () => ({ id: 't', riderId: 'r', firstName: 'Ali', active: true, revokedAt: null, contacts: [{ id: 'c', name: 'Ammi', phoneE164: '+923001234567' }] }),
      countRecentNotifications: async () => 0,
      recordNotifiedScan: async () => {},
      sendSms: async () => ({ sid: null, ok: false }),
    },
  );
  const out = (await res.json()) as { ok: boolean; sentCount: number };
  assert.deepEqual([out.ok, out.sentCount], [false, 0]);
});
