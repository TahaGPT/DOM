/** Review fix 2026-11-29: onboarding contacts and bike reach the server (SOS reads contacts there), idempotently. */
import { syncContacts, syncFirstBike } from '../api';

jest.mock('@/lib/queueExport', () => ({ queue: { enqueue: jest.fn() }, uuidV4: jest.fn(() => 'u') }));
jest.mock('@/lib/queue', () => ({ queue: { enqueue: jest.fn() }, registerQueueHandler: jest.fn() }));

function fakeSb(tables: Record<string, Record<string, unknown>[]>) {
  const inserted: Record<string, Record<string, unknown>[]> = {};
  const from = (table: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      is: () => query,
      limit: () => query,
      then: (res: (v: { data: unknown; error: null }) => unknown) => res({ data: tables[table] ?? [], error: null }),
      insert: async (rows: Record<string, unknown> | Record<string, unknown>[]) => {
        const list = Array.isArray(rows) ? rows : [rows];
        (inserted[table] ??= []).push(...list);
        (tables[table] ??= []).push(...list);
        return { error: null };
      },
    };
    return query;
  };
  return { sb: { from } as never, inserted };
}

it('adds only contacts the server does not have yet, in order after existing ones', async () => {
  const { sb, inserted } = fakeSb({ emergency_contacts: [{ phone_e164: '+923001111111', sort_order: 0 }] });
  await syncContacts(sb, 'u1', [
    { id: 'a', name: 'Ammi', phone: '+923001111111' },
    { id: 'b', name: ' Bilal ', phone: '+923002222222', relationship: 'Brother' },
  ]);
  expect(inserted.emergency_contacts).toEqual([
    { user_id: 'u1', name: 'Bilal', phone_e164: '+923002222222', relationship: 'Brother', sort_order: 1, sms_enabled: true, help_circle: true },
  ]);
  // a queued retry inserts nothing new
  await syncContacts(sb, 'u1', [{ id: 'b', name: 'Bilal', phone: '+923002222222' }]);
  expect(inserted.emergency_contacts).toHaveLength(1);
});

it('adds the onboarding bike as primary only once', async () => {
  const { sb, inserted } = fakeSb({ bikes: [] });
  await syncFirstBike(sb, 'u1', { make: 'Honda', model: 'CD 70', year: '2022', fuelType: 'petrol', capacity: '8.5' });
  expect(inserted.bikes).toEqual([
    { user_id: 'u1', make: 'Honda', model: 'CD 70', year: 2022, fuel_type: 'petrol', tank_litres: 8.5, range_km: null, is_primary: true },
  ]);
  await syncFirstBike(sb, 'u1', { make: 'Honda', model: 'CD 70', year: '2022', fuelType: 'petrol', capacity: '8.5' });
  expect(inserted.bikes).toHaveLength(1);
});
