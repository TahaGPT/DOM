import assert from 'node:assert/strict';
import test from 'node:test';
import {
  handle,
  type DispatchContact,
  type IncidentActionRecord,
  type IncidentRecord,
  type SosDispatchDeps,
} from './handler.ts';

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
    getIncident: async (uid, id) => {
      const inc = incidents.get(id);
      return inc && inc.userId === uid ? inc : null;
    },
    upsertIncident: async (row) => {
      const rec: IncidentRecord = { ...row, resolvedAt: null };
      incidents.set(row.id, rec);
      return rec;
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
    sendTwilioSms: async (to, body) => {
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
        incident_id: 'inc-1',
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
  assert.equal(tracks.get('inc-1')?.token, 'live_tok_abc123');
});

test('sos-dispatch ?action=resolve marks safe, stops live track, and sends follow-up', async () => {
  const { deps, tracks, smsSent, pushSent } = makeHarness();

  await handle(
    new Request('https://example.supabase.co/functions/v1/sos-dispatch', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        incident_id: 'inc-2',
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
      body: JSON.stringify({ incident_id: 'inc-2' }),
    }),
    deps,
  );
  assert.equal(resolveRes.status, 200);
  assert.ok(tracks.get('inc-2')?.stoppedAt, 'live track stopped');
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
        incident_id: 'inc-3',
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
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    }),
    deps,
  );
  assert.equal(cbRes.status, 200);
  assert.equal(smsAction?.status, 'delivered');
});

