import { parsePhoton, searchPlaces } from '../geocode';

it('turns Photon results into labelled places and skips unnamed ones', () => {
  expect(
    parsePhoton({
      features: [
        { geometry: { coordinates: [73.04, 33.72] }, properties: { name: 'Shell', district: 'Zero Point' } },
        { geometry: { coordinates: [73.0, 33.0] }, properties: {} },
      ],
    }),
  ).toEqual([{ lat: 33.72, lng: 73.04, label: 'Shell, Zero Point' }]);
});

it('does not search for 1-letter queries', async () => {
  const f = jest.fn();
  expect(await searchPlaces('a', null, f as never)).toEqual([]);
  expect(f).not.toHaveBeenCalled();
});
