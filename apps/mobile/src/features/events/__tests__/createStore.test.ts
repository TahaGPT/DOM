import { kv } from '@/lib/kv';
import { DRAFT_KEY, defaultStart, emptyDraft, publishReasons, stepReasons, useCreateRide } from '../createStore';

const NOW = new Date('2026-11-30T10:00:00+05:00'); // Monday

it('defaults to next Saturday at 07:00, Steady pace, public, no capacity limit', () => {
  const d = new Date(defaultStart(NOW));
  expect(d.getDay()).toBe(6);
  expect([d.getHours(), d.getMinutes()]).toEqual([7, 0]);
  expect(emptyDraft(NOW)).toMatchObject({ pace: 'steady', visibility: 'public', capacity: null, approvalRequired: false });
});

it('lists every reason Publish is disabled, per step', () => {
  const d = emptyDraft(NOW);
  expect(publishReasons(d, NOW.getTime())).toEqual(['title', 'meet']);
  expect(stepReasons('basics', { ...d, title: 'Murree run', startsAt: '2026-11-29T07:00:00Z' }, NOW.getTime())).toEqual(['timePast']);
  const withDest = { ...d, title: 'Murree run', meet: { lat: 33.7, lng: 73.0, label: 'Shell' }, dest: { lat: 33.9, lng: 73.4, label: 'Murree' } };
  expect(publishReasons(withDest, NOW.getTime())).toEqual(['route']);
  expect(publishReasons({ ...withDest, skipRoute: true }, NOW.getTime())).toEqual([]);
  expect(stepReasons('details', { ...d, rules: 'x'.repeat(501), capacity: 1 })).toEqual(['rulesLong', 'capacity']);
});

it('every change is saved locally and “Resume draft” restores every field', () => {
  kv.remove(DRAFT_KEY('u1'));
  const s = useCreateRide.getState();
  s.open('u1');
  useCreateRide.getState().set({ title: 'Murree Breakfast Run', meet: { lat: 33.72, lng: 73.04, label: 'Shell, Zero Point' }, pace: 'chill' });
  // app killed → reopened
  useCreateRide.getState().open('u1');
  expect(useCreateRide.getState().resumable).toBe(true);
  expect(useCreateRide.getState().draft.title).toBe('');
  useCreateRide.getState().resume();
  expect(useCreateRide.getState().draft).toMatchObject({ title: 'Murree Breakfast Run', pace: 'chill', meet: { label: 'Shell, Zero Point' } });
  useCreateRide.getState().discard();
  useCreateRide.getState().open('u1');
  expect(useCreateRide.getState().resumable).toBe(false);
});

it('moving the meeting point clears a route drawn for the old one', () => {
  useCreateRide.getState().open('u2');
  useCreateRide.getState().set({ route: { polyline: 'abc', distanceM: 1000, durationS: 60 } });
  useCreateRide.getState().set({ meet: { lat: 1, lng: 2, label: 'x' } });
  expect(useCreateRide.getState().draft.route).toBeNull();
});
