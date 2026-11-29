import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { handlePushFanout, type PushFanoutDeps } from './handler.ts';

function makeRequest(body: unknown, authorization = 'Bearer tok', method = 'POST'): Request {
  return new Request('http://localhost/push-fanout', {
    method,
    headers: {
      'content-type': 'application/json',
      authorization,
    },
    body: body !== null ? JSON.stringify(body) : undefined,
  });
}

function makeDeps(overrides: Partial<PushFanoutDeps> = {}): PushFanoutDeps {
  return {
    userIdFor: async () => 'host-1',
    getEventHostId: async () => 'host-1',
    getAttendeeTokens: async () => [
      { userId: 'u1', token: 'ExponentPushToken[aaa]' },
      { userId: 'u2', token: 'ExponentPushToken[bbb]' },
    ],
    sendPushBatch: async () => true,
    ...overrides,
  };
}

describe('push-fanout handler (F4.1)', () => {
  it('fans out deduplicated push notifications and excludes host', async () => {
    let sentTokens: string[] = [];
    const deps = makeDeps({
      getAttendeeTokens: async () => [
        { userId: 'host-1', token: 'ExponentPushToken[host]' },
        { userId: 'u1', token: 'ExponentPushToken[aaa]' },
        { userId: 'u1', token: 'ExponentPushToken[aaa]' },
        { userId: 'u2', token: 'ExponentPushToken[bbb]' },
      ],
      sendPushBatch: async (msgs) => {
        sentTokens = msgs.map((m) => m.to);
        return true;
      },
    });

    const res = await handlePushFanout(
      makeRequest({ eventId: 'ev-1', title: 'Ride update', body: 'Meet moved' }),
      deps,
    );
    assert.equal(res.status, 200);
    const json = (await res.json()) as { ok: boolean; sentCount: number };
    assert.equal(json.ok, true);
    assert.equal(json.sentCount, 2);
    assert.deepEqual(sentTokens, ['ExponentPushToken[aaa]', 'ExponentPushToken[bbb]']);
  });

  it('rejects non-host with 403 and unauthenticated with 401', async () => {
    const unauth = await handlePushFanout(
      makeRequest({ eventId: 'ev-1', title: 'Hi', body: 'Body' }, ''),
      makeDeps({ userIdFor: async () => null }),
    );
    assert.equal(unauth.status, 401);

    const nonHost = await handlePushFanout(
      makeRequest({ eventId: 'ev-1', title: 'Hi', body: 'Body' }),
      makeDeps({ userIdFor: async () => 'other-user' }),
    );
    assert.equal(nonHost.status, 403);
  });
});
