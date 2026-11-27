import { CHUNK, chunkedStorage } from '@/lib/secureStorage';

function memory() {
  const m = new Map<string, string>();
  return { m, b: { get: async (k: string) => m.get(k) ?? null, set: async (k: string, v: string) => void m.set(k, v), del: async (k: string) => void m.delete(k) } };
}

it('round-trips a session larger than one Secure Store value, in chunks with safe keys', async () => {
  const { m, b } = memory();
  const s = chunkedStorage(b);
  const value = 'x'.repeat(CHUNK * 2 + 10);
  await s.setItem('sb-abc-auth-token', value);
  expect(m.get('sb-abc-auth-token.n')).toBe('3');
  expect(await s.getItem('sb-abc-auth-token')).toBe(value);
  await s.setItem('weird key/1', 'short');
  expect(m.has('weird_key_1.0')).toBe(true);
});

it('shrinking or removing a value leaves no stale chunks behind', async () => {
  const { m, b } = memory();
  const s = chunkedStorage(b);
  await s.setItem('k', 'y'.repeat(CHUNK * 3));
  await s.setItem('k', 'small');
  expect([...m.keys()].sort()).toEqual(['k.0', 'k.n']);
  await s.removeItem('k');
  expect(m.size).toBe(0);
  expect(await s.getItem('k')).toBeNull();
});

it('a torn write (missing chunk) reads as signed out, not as garbage', async () => {
  const { m, b } = memory();
  const s = chunkedStorage(b);
  await s.setItem('k', 'z'.repeat(CHUNK + 5));
  m.delete('k.1');
  expect(await s.getItem('k')).toBeNull();
});
