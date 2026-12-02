import { beaconUrl } from '../messages';

jest.mock('@/lib/env', () => ({ config: { liveBaseUrl: '' } }));

it('with no live site address configured there is no link at all (never a dead one)', () => {
  expect(beaconUrl('abc')).toBeNull();
});
