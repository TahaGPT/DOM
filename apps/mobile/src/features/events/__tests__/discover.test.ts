import { classesForCc, groupMyRides, weekendWindow, type MyRide } from '../discover';

jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn() }));

it('“This weekend” is Friday to Sunday night (from now, if the weekend has started)', () => {
  const wed = new Date(2026, 11, 2, 10, 0); // Wed 2 Dec
  const w = weekendWindow(wed);
  expect([w.from.getDay(), w.from.getDate(), w.to.getDay(), w.to.getDate()]).toEqual([5, 4, 0, 6]);
  const sat = new Date(2026, 11, 5, 15, 0);
  expect(weekendWindow(sat).from).toEqual(sat);
});

it('a bike joins rides of its class and below', () => {
  expect(classesForCc(70)).toEqual(['any', '70cc']);
  expect(classesForCc(150)).toEqual(['any', '70cc', '125cc', '150cc']);
  expect(classesForCc(null)).toBeNull();
});

it('my rides split into hosting, going and past', () => {
  const mk = (id: string, startsAt: string, role: string, status = 'published'): MyRide => ({
    event: { id, startsAt, status } as MyRide['event'],
    myStatus: 'going',
    myRole: role,
    going: 2,
  });
  const now = Date.parse('2026-12-01T00:00:00Z');
  const g = groupMyRides([mk('a', '2026-12-05T02:00:00Z', 'lead'), mk('b', '2026-12-06T02:00:00Z', 'rider'), mk('c', '2026-11-20T02:00:00Z', 'rider'), mk('d', '2026-12-07T02:00:00Z', 'rider', 'cancelled')], now);
  expect([g.hosting.map((r) => r.event.id), g.going.map((r) => r.event.id), g.past.map((r) => r.event.id)]).toEqual([['a'], ['b'], ['c', 'd']]);
});
