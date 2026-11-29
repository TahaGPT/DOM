import { secureToken, secureUuid } from '../random';

it('secure UUIDs are RFC 4122 v4 and unique', () => {
  const ids = new Set(Array.from({ length: 200 }, secureUuid));
  expect(ids.size).toBe(200);
  for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

it('secure tokens use only the given alphabet and length', () => {
  const t = secureToken(22, 'abc23');
  expect(t).toHaveLength(22);
  expect(t).toMatch(/^[abc23]+$/);
  expect(secureToken(22, 'abc23')).not.toBe(t);
});
