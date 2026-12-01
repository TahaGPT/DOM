import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { PlaceActions } from '../PlaceActions';
import type { Place } from '../types';

const mockReport = jest.fn();
const mockCheckIn = jest.fn();
jest.mock('../api', () => ({
  reportPlace: (...a: unknown[]) => mockReport(...a),
  checkInPlace: (...a: unknown[]) => mockCheckIn(...a),
  classifyCheckInError: (e: Error) => (/TOO_FAR/.test(e.message) ? 'too_far' : 'unknown'),
}));
jest.mock('@/sim/sensors', () => ({ locationHub: { snapshot: () => ({ latest: { lat: 33.7, lng: 73 } }) } }));

const p = (over: Partial<Place>): Place => ({ id: 'p1', name: 'X', category: 'tyre', distanceM: 900, bearingDeg: 0, lat: 1, lng: 1, phone: null, address: null, openingHours: null, source: 'community', verifiedAt: '', partnerTier: null, emergency: false, note: null, confirmCount: 0, lastConfirmedAt: null, mine: false, checkinState: null, checkinAt: null, ...over });

describe('PlaceActions', () => {
  beforeEach(() => jest.clearAllMocks());
  it('community spot: "Still here" and "Closed" reports', async () => {
    await renderUI(<PlaceActions place={p({})} />);
    await fireEvent.press(screen.getByTestId('confirm-p1'));
    await waitFor(() => expect(mockReport).toHaveBeenCalledWith('p1', 'confirm'));
    await fireEvent.press(screen.getByTestId('closed-p1'));
    await waitFor(() => expect(mockReport).toHaveBeenCalledWith('p1', 'closed'));
  });
  it('your own spot cannot be confirmed by you', async () => {
    await renderUI(<PlaceActions place={p({ mine: true })} />);
    expect(screen.queryByTestId('actions-p1')).toBeNull();
  });
  it('OSM place far away: no buttons at all', async () => {
    await renderUI(<PlaceActions place={p({ source: 'osm' })} />);
    expect(screen.queryByTestId('actions-p1')).toBeNull();
  });
  it('OSM place within 150 m: open/closed check-in with the rider position', async () => {
    await renderUI(<PlaceActions place={p({ source: 'osm', distanceM: 60 })} />);
    await fireEvent.press(screen.getByTestId('open-now-p1'));
    await waitFor(() => expect(mockCheckIn).toHaveBeenCalledWith('p1', 'open', 33.7, 73));
  });
  it('a refused check-in is explained, not silent', async () => {
    mockCheckIn.mockRejectedValue(new Error('TOO_FAR'));
    await renderUI(<PlaceActions place={p({ source: 'osm', distanceM: 60 })} />);
    await fireEvent.press(screen.getByTestId('closed-now-p1'));
    await waitFor(() => expect(screen.getByText(/within 150 m/)).toBeTruthy());
  });
});
