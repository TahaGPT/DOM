import assert from 'node:assert/strict';
import test from 'node:test';
import {
  handle,
  type DispatchContact,
  type IncidentActionRecord,
  type IncidentRecord,
  type SosDispatchDeps,
} from './handler.ts';

const INC1 = '11111111-1111-4111-8111-111111111111';
const INC2 = '22222222-2222-4222-8222-222222222222';
const INC3 = '33333333-3333-4333-8333-333333333333';

function makeHarness() {
  const incidents = new Map<string, IncidentRecord>();
  const tracks = new Map<string, { token: string; expiresAt: string; stoppedAt?: string }>();
  const actions: IncidentActionRecord[] = [];
  const smsSent: { to: string; body: string }[] = [];
  const pushSent: { tokens: string[]; title: string; channelId: string }[] = [];
  const fixedNow = Date.UTC(2026, 10, 29, 9, 30, 0);

  const contacts: DispatchContact[] = [
    { id: 'c1', name: 'Sara', phoneE164: '+923001111111', relationship: 'sister', smsEnabled: true },
    { id: 'c2', name: 'Bilal', phoneE164: '+923002222222', relationship: null, smsEnabled: false },
  ];

  const deps: SosDispatchDeps = {
    now: () => fixedNow,
    generateToken: () => 'live_tok_abc123',
    userIdFor: async (auth) => (auth === 'Bearer valid' ? 'user-1' : null),
    getRiderProfile: async () => ({ name: 'Ali', phone: '+923009999999', language: 'en' }),
    liveBaseUrl: 'https://dom-live.pages.dev',
    emergencyNumber: null,
    smsPrefix: '[TEST] ',
    getIncident: async (uid, id) => {
      const inc = incidents.get(id);
      return inc && inc.userId === uid ? inc : null;
    },
    claimIncident: async (row) => {
      const inc = incidents.get(row.id);
      if (!inc) {
        incidents.set(row.id, {
          id: row.id, userId: row.userId, type: row.type, status: 'dispatching', eventId: row.eventId,
          lat: row.lat, lng: row.lng, place: row.place, dispatchedAt: row.at, resolvedAt: null,
        });
        return 'claimed';
      }
      if (inc.userId !== row.userId) return 'forbidden';
      if (inc.status === 'dispatched' || inc.status === 'resolved') return 'done';
      if (inc.status === 'dispatching') return 'busy';
      inc.status = 'dispatching';
      return 'claimed';
    },
    finishIncident: async (_uid, id, at) => {
      const inc = incidents.get(id)!;
      const done = { ...inc, status: 'dispatched' as const, dispatchedAt: at };
      incidents.set(id, done);
      return done;
    },
    verifyCallback: async (req) => {
      if (req.headers.get('X-Twilio-Signature') !== 'valid-sig') return null;
      const form = await req.formData();
      const out: Record<string, string> = {};
      form.forEach((v, k) => (out[k] = String(v)));
      return out;
    },
    resolveIncident: async (uid, id, resolvedAt) => {
      const inc = incidents.get(id);
      if (!inc || inc.userId !== uid) return null;
      const updated = { ...inc, status: 'resolved' as const, resolvedAt };
      incidents.set(id, updated);
      return updated;
    },
    createLiveTrack: async (row) => {
      const t = { token: row.token, expiresAt: row.expiresAt };
      tracks.set(row.incidentId, t);
      return t;
    },
    getLiveTrackByIncident: async (id) => tracks.get(id) ?? null,
    stopLiveTrack: async (id, stoppedAt) => {
      const t = tracks.get(id);
      if (t) t.stoppedAt = stoppedAt;
    },
    getEnabledContacts: async () => contacts,
    getConvoyPushTokens: async (eventId) => (eventId === 'evt-1' ? ['ExponentPushToken[1]', 'ExponentPushToken[2]'] : []),
    sendExpoPush: async (tokens, payload) => {
      pushSent.push({ tokens, title: payload.title, channelId: payload.channelId });
      return { okCount: tokens.length };
    },
    sendSms: async (to, body) => {
      smsSent.push({ to, body });
      return { sid: `SM_${smsSent.length}`, status: 'sending' };
    },
    insertAction: async (row) => {
      const rec: IncidentActionRecord = {
        ...row,
        id: `act_${actions.length + 1}`,
        createdAt: new Date(fixedNow).toISOString(),
      };
      actions.push(rec);
      return rec;
    },
    listActions: async (id) => actions.filter((a) => a.incidentId === id),
    updateActionBySid: async (sid, status) => {
      for (const a of actions) {
        if (a.providerSid === sid) a.status = status;
      }
    },
  };

  return { deps, incidents, tracks, actions, smsSent, pushSent, fixedNow };
}

test('sos-dispatch is idempotent on incident_id, skips smsEnabled=false, and sets 2h expiry', async () => {
  const { deps, tracks, smsSent, pushSent, fixedNow } = makeHarness();

  const makeReq = () =>
    new Request('https://example.supabase.co/functions/v1/sos-dispatch', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        incident_id: INC1,
        type: 'crash',
        event_id: 'evt-1',
        location: { lat: 33.6844, lng: 73.0479, place: 'Margalla Rd' },
      }),
    });

  const res1 = await handle(makeReq(), deps);
  assert.equal(res1.status, 200);
  const body1 = (await res1.json()) as { idempotent: boolean; liveTrackToken: string; liveTrackExpiresAt: string };
  assert.equal(body1.idempotent, false);
  assert.equal(body1.liveTrackToken, 'live_tok_abc123');
  assert.equal(
    Date.parse(body1.liveTrackExpiresAt) - fixedNow,
    2 * 60 * 60 * 1000,
    'live track expires in 2 hours',
  );
  assert.equal(smsSent.length, 1, 'only Sara (smsEnabled=true) gets SMS');
  assert.equal(smsSent[0].to, '+923001111111');
  assert.match(smsSent[0].body, /Margalla Rd/);
  assert.equal(pushSent.length, 1);
  assert.equal(pushSent[0].channelId, 'sos_critical');

  // Second call with identical incident_id must not re-send SMS or push
  const res2 = await handle(makeReq(), deps);
  assert.equal(res2.status, 200);
  const body2 = (await res2.json()) as { idempotent: boolean; liveTrackToken: string };
  assert.equal(body2.idempotent, true);
  assert.equal(body2.liveTrackToken, 'live_tok_abc123');
  assert.equal(smsSent.length, 1);
  assert.equal(pushSent.length, 1);
  assert.equal(tracks.get(INC1)?.token, 'live_tok_abc123');
});

test('sos-dispatch ?action=resolve marks safe, stops live track, and sends follow-up', async () => {
  const { deps, tracks, smsSent, pushSent } = makeHarness();

  await handle(
    new Request('https://example.supabase.co/functions/v1/sos-dispatch', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        incident_id: INC2,
        type: 'crash',
        event_id: 'evt-1',
        location: { lat: 33.6, lng: 73.0 },
      }),
    }),
    deps,
  );

  const resolveRes = await handle(
    new Request('https://example.supabase.co/functions/v1/sos-dispatch?action=resolve', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid', 'Content-Type': 'application/json' },
      body: JSON.stringify({ incident_id: INC2 }),
    }),
    deps,
  );
  assert.equal(resolveRes.status, 200);
  assert.ok(tracks.get(INC2)?.stoppedAt, 'live track stopped');
  assert.equal(smsSent.length, 2, 'follow-up SMS sent');
  assert.match(smsSent[1].body, /marked themselves safe/i);
  assert.equal(pushSent.length, 2, 'follow-up push sent');
});

test('sos-dispatch ?callback=1 updates action status from Twilio webhook', async () => {
  const { deps, actions } = makeHarness();

  await handle(
    new Request('https://example.supabase.co/functions/v1/sos-dispatch', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        incident_id: INC3,
        type: 'manual',
        location: { lat: 33.6, lng: 73.0 },
      }),
    }),
    deps,
  );

  const smsAction = actions.find((a) => a.kind === 'sms');
  assert.equal(smsAction?.status, 'sending');

  const form = new URLSearchParams({ MessageSid: smsAction!.providerSid!, MessageStatus: 'delivered' });
  const cbRes = await handle(
    new Request('https://example.supabase.co/functions/v1/sos-dispatch?callback=1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Twilio-Signature': 'valid-sig' },
      body: form.toString(),
    }),
    deps,
  );
  assert.equal(cbRes.status, 200);
  assert.equal(smsAction?.status, 'delivered');
});


const post = (body: Record<string, unknown>, auth = 'Bearer valid', q = '') =>
  new Request(`https://example.supabase.co/functions/v1/sos-dispatch${q}`, {
    method: 'POST',
    headers: { Authorization: auth, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

test('another user can never take over an incident id, and overlapping retries never double-send', async () => {
  const { deps, incidents, smsSent } = makeHarness();
  incidents.set(INC1, {
    id: INC1, userId: 'someone-else', type: 'crash', status: 'dispatched', eventId: null,
    lat: 1, lng: 1, place: null, dispatchedAt: null, resolvedAt: null,
  });
  const res = await handle(post({ incident_id: INC1, type: 'crash', location: { lat: 33.6, lng: 73 } }), deps);
  assert.equal(res.status, 404);
  assert.equal(incidents.get(INC1)?.userId, 'someone-else', 'the other rider’s incident is untouched');
  assert.equal(smsSent.length, 0);

  incidents.set(INC2, {
    id: INC2, userId: 'user-1', type: 'crash', status: 'dispatching', eventId: null,
    lat: 1, lng: 1, place: null, dispatchedAt: null, resolvedAt: null,
  });
  const busy = await handle(post({ incident_id: INC2, type: 'crash', location: { lat: 33.6, lng: 73 } }), deps);
  assert.equal(busy.status, 409);
  assert.equal(smsSent.length, 0);
});

test('TEST backend: SMS say [TEST], never name 1122, link the live page; without a live page they link a map pin', async () => {
  const h = makeHarness();
  await handle(post({ incident_id: INC1, type: 'crash', location: { lat: 33.68441, lng: 73.04792 } }), h.deps);
  assert.match(h.smsSent[0]!.body, /^\[TEST\] DOM ALERT/);
  assert.doesNotMatch(h.smsSent[0]!.body, /1122/);
  assert.match(h.smsSent[0]!.body, /https:\/\/dom-live\.pages\.dev\/\?t=live_tok_abc123/);

  const h2 = makeHarness();
  h2.deps.liveBaseUrl = null;
  h2.deps.emergencyNumber = '1122';
  h2.deps.smsPrefix = '';
  await handle(post({ incident_id: INC1, type: 'crash', location: { lat: 33.68441, lng: 73.04792 } }), h2.deps);
  assert.match(h2.smsSent[0]!.body, /https:\/\/maps\.google\.com\/\?q=33\.68441,73\.04792/);
  assert.match(h2.smsSent[0]!.body, /call 1122/);
});

test('"I\'m safe" time is Pakistan time; forged or unsigned delivery callbacks are rejected', async () => {
  const h = makeHarness(); // fixedNow = 09:30 UTC = 14:30 PKT
  await handle(post({ incident_id: INC2, type: 'crash', location: { lat: 33.6, lng: 73 } }), h.deps);
  await handle(post({ incident_id: INC2 }, 'Bearer valid', '?action=resolve'), h.deps);
  assert.match(h.smsSent.at(-1)!.body, /at 14:30/);

  const sid = h.actions.find((a) => a.kind === 'sms')!.providerSid!;
  const forged = await handle(
    new Request('https://example.supabase.co/functions/v1/sos-dispatch?callback=1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ MessageSid: sid, MessageStatus: 'delivered' }).toString(),
    }),
    h.deps,
  );
  assert.equal(forged.status, 403);
  assert.equal(h.actions.find((a) => a.kind === 'sms')!.status, 'sending');
});

test('a failed SMS is recorded as failed, and bad ids or locations are refused', async () => {
  const h = makeHarness();
  h.deps.sendSms = async () => ({ sid: null, status: 'failed' });
  await handle(post({ incident_id: INC3, type: 'manual', location: { lat: 33.6, lng: 73 } }), h.deps);
  assert.equal(h.actions.find((a) => a.kind === 'sms')!.status, 'failed');
  assert.equal((await handle(post({ incident_id: 'not-a-uuid', type: 'crash' }), h.deps)).status, 400);
  assert.equal((await handle(post({ incident_id: INC1, type: 'crash', location: { lat: 95, lng: 73 } }), h.deps)).status, 400);
  assert.equal((await handle(post({ incident_id: INC1, type: 'crash', location: { lat: 33 } }), h.deps)).status, 400);
});

test('a rider with no number (email or Google sign-in) still gets a clean text: no blank number, and with a number it is shown', async () => {
  const none = makeHarness();
  none.deps.getRiderProfile = async () => ({ name: 'Ali', phone: '', language: 'en' });
  await handle(post({ incident_id: INC1, type: 'crash', location: { lat: 33.68441, lng: 73.04792 } }), none.deps);
  assert.match(none.smsSent[0]!.body, /Call Ali now\./);
  assert.doesNotMatch(none.smsSent[0]!.body, /Call Ali: /);

  const some = makeHarness();
  some.deps.getRiderProfile = async () => ({ name: 'Ali', phone: '+923001234567', language: 'ur' });
  await handle(post({ incident_id: INC1, type: 'crash', location: { lat: 33.68441, lng: 73.04792 } }), some.deps);
  assert.match(some.smsSent[0]!.body, /Call Ali: \+923001234567\./);
});
