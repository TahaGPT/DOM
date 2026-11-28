import { describe, it, before, mock } from 'node:test';
import assert from 'node:assert/strict';
import { handleHelpDispatch, type HelpDispatchDeps } from './handler.ts';

// ── Helpers ─────────────────────────────────────────────────────────────────

function makeRequest(
  body: unknown,
  search: Record<string, string> = {},
  authorization = 'Bearer tok',
  method = 'POST',
): Request {
  const url = new URL('http://localhost/help-dispatch');
  for (const [k, v] of Object.entries(search)) url.searchParams.set(k, v);
  return new Request(url, {
    method,
    headers: {
      'content-type': 'application/json',
      authorization,
    },
    body: body !== null ? JSON.stringify(body) : undefined,
  });
}

function makeDeps(overrides: Partial<HelpDispatchDeps> = {}): HelpDispatchDeps {
  return {
    liveBaseUrl: 'https://live.dom.test',
    userIdFor: async () => 'uid-rider',
    getRiderProfile: async () => ({ name: 'Ahmed', phone: '+923001234567', language: 'en' }),
    findRequest: async () => null,
    createRequest: async (row) => ({ id: row.id }),
    createRecipient: async (row) => ({ id: 'rec-' + row.name }),
    updateRecipientStatus: async () => {},
    updateRequestStatus: async () => {},
    sendPush: async () => true,
    sendSms: async () => ({ sid: 'SID1', ok: true }),
    ...overrides,
  };
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe('help-dispatch handler', () => {
  it('creates a request and returns requestId', async () => {
    const deps = makeDeps();
    const req = makeRequest({
      clientId: 'client-1',
      problem: 'puncture',
      lat: 33.6,
      lng: 73.1,
      recipients: [
        { contactId: 'c1', name: 'Bilal', phoneE164: '+923001111111', smsEnabled: true, pushToken: null },
      ],
    });
    const res = await handleHelpDispatch(req, deps);
    assert.equal(res.status, 200);
    const json = await res.json() as { requestId: string };
    assert.ok(typeof json.requestId === 'string', 'should return requestId');
  });

  it('is idempotent: returns existing requestId on duplicate clientId', async () => {
    const existingId = 'existing-req-id';
    const deps = makeDeps({ findRequest: async () => ({ id: existingId }) });
    const req = makeRequest({
      clientId: 'client-dup',
      problem: 'fuel',
      recipients: [],
    });
    const res = await handleHelpDispatch(req, deps);
    assert.equal(res.status, 200);
    const json = await res.json() as { requestId: string; idempotent: boolean };
    assert.equal(json.requestId, existingId);
    assert.equal(json.idempotent, true);
  });

  it('returns 401 when authorization is missing', async () => {
    const deps = makeDeps({ userIdFor: async () => null });
    const req = makeRequest({
      clientId: 'client-auth',
      problem: 'lost',
      recipients: [],
    }, {}, '');
    const res = await handleHelpDispatch(req, deps);
    assert.equal(res.status, 401);
  });

  it('closes a request with action=close', async () => {
    let closedId = '';
    let closedStatus = '';
    const deps = makeDeps({
      updateRequestStatus: async (id, status) => {
        closedId = id;
        closedStatus = status;
      },
    });
    const req = makeRequest(null, { action: 'close', requestId: 'req-123', status: 'moving' }, 'Bearer tok', 'POST');
    const res = await handleHelpDispatch(req, deps);
    assert.equal(res.status, 200);
    assert.equal(closedId, 'req-123');
    assert.equal(closedStatus, 'moving');
  });

  it('routes push-token recipients via push channel', async () => {
    let pushCalled = false;
    const deps = makeDeps({
      sendPush: async () => { pushCalled = true; return true; },
      sendSms: async () => { throw new Error('should not send SMS'); },
    });
    const req = makeRequest({
      clientId: 'client-push',
      problem: 'battery',
      recipients: [
        { contactId: 'c2', name: 'Sara', phoneE164: null, smsEnabled: false, pushToken: 'ExponentPushToken[abc]' },
      ],
    });
    const res = await handleHelpDispatch(req, deps);
    assert.equal(res.status, 200);
    assert.ok(pushCalled, 'sendPush should have been called');
  });

  it('routes sms-only recipients via sms channel', async () => {
    let smsCalled = false;
    const deps = makeDeps({
      sendSms: async () => { smsCalled = true; return { sid: 'S1', ok: true }; },
    });
    const req = makeRequest({
      clientId: 'client-sms',
      problem: 'wont_start',
      recipients: [
        { contactId: 'c3', name: 'Dada', phoneE164: '+923002222222', smsEnabled: true, pushToken: null },
      ],
    });
    const res = await handleHelpDispatch(req, deps);
    assert.equal(res.status, 200);
    assert.ok(smsCalled, 'sendSms should have been called');
  });
});

