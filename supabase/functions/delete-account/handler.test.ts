// Runs under Deno (`pnpm test:functions`) and Node ≥ 22.18 (`node --test supabase/functions`): node:test is supported by both.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, type Deps } from './handler.ts';

function fakeDb() {
  const users = new Set(['u1', 'u2']);
  const rows = { profiles: new Set(['u1', 'u2']), emergency_contacts: new Set(['u1']), bikes: new Set(['u1', 'u2']) };
  const deps: Deps = {
    userIdFor: async (a) => (a === 'Bearer good-u1' ? 'u1' : null),
    deleteData: async (uid) => Object.values(rows).forEach((t) => t.delete(uid)),
    deleteAuthUser: async (uid) => (users.delete(uid) ? 'deleted' : 'not_found'),
  };
  return { users, rows, deps };
}

const post = (auth?: string) => new Request('http://x/delete-account', { method: 'POST', headers: auth ? { Authorization: auth } : {} });

test('removes the caller’s contacts, bikes, profile and auth user — and nobody else’s', async () => {
  const { users, rows, deps } = fakeDb();
  const res = await handle(post('Bearer good-u1'), deps);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { deleted: true, alreadyGone: false });
  assert.equal(users.has('u1'), false);
  for (const t of Object.values(rows)) assert.equal(t.has('u1'), false);
  assert.equal(users.has('u2'), true);
  assert.equal(rows.bikes.has('u2'), true);
});

test('is idempotent: running it again after the data is gone still succeeds', async () => {
  const { deps } = fakeDb();
  await handle(post('Bearer good-u1'), deps);
  const again = await handle(post('Bearer good-u1'), deps);
  assert.equal(again.status, 200);
  assert.deepEqual(await again.json(), { deleted: true, alreadyGone: true });
});

test('refuses callers without a valid session, and non-POST methods', async () => {
  const { users, deps } = fakeDb();
  assert.equal((await handle(post(), deps)).status, 401);
  assert.equal((await handle(post('Bearer forged'), deps)).status, 401);
  assert.equal((await handle(new Request('http://x', { method: 'GET' }), deps)).status, 405);
  assert.equal((await handle(new Request('http://x', { method: 'OPTIONS' }), deps)).status, 204);
  assert.equal(users.size, 2);
});

test('a database failure is reported as an error, never as success', async () => {
  const { deps } = fakeDb();
  const res = await handle(post('Bearer good-u1'), { ...deps, deleteData: async () => Promise.reject(new Error('db down')) });
  assert.equal(res.status, 500);
});

test('also removes the rider’s stored photos', async () => {
  const { deps } = fakeDb();
  const removed: string[] = [];
  const res = await handle(post('Bearer good-u1'), { ...deps, deleteFiles: async (uid) => void removed.push(uid) });
  assert.equal(res.status, 200);
  assert.deepEqual(removed, ['u1']);
});
