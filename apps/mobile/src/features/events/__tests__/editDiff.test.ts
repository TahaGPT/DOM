import { emptyDraft } from '../createStore';
import { diffForNotify, noteText } from '../editDiff';

const base = {
  ...emptyDraft(new Date('2026-11-30T10:00:00Z')),
  title: 'Murree run',
  startsAt: '2026-12-05T02:00:00Z',
  meet: { lat: 33.72, lng: 73.04, label: 'Shell, Zero Point' },
};

it('time, meeting point and route changes produce system updates', () => {
  const notes = diffForNotify(base, { ...base, startsAt: '2026-12-05T02:30:00Z', meet: { lat: 33.7, lng: 73.06, label: 'PSO, F-8' } });
  expect(notes.map((n) => n.kind)).toEqual(['time', 'meet']);
  expect(noteText(notes[1]!)).toBe('Meeting point moved to PSO, F-8');
  expect(noteText(notes[0]!)).toMatch(/^Time changed from .+ to .+$/);
  const route = diffForNotify(base, { ...base, route: { polyline: 'x', distanceM: 62000, durationS: 1 } });
  expect(route).toEqual([{ kind: 'route', distanceM: 62000 }]);
});

it('cosmetic changes notify nobody', () => {
  expect(diffForNotify(base, { ...base, title: 'Murree Breakfast Run', rules: 'Helmets on', coverPreset: 'dawn', pace: 'chill' })).toEqual([]);
});
