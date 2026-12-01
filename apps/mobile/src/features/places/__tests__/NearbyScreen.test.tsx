import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import NearbyTab from '@/app/(tabs)/nearby';
import type { Place } from '../types';

const mockState: { value: Record<string, unknown> } = { value: {} };
const mockParams: { category?: string } = {};
jest.mock('../usePlacesNearby', () => ({ usePlacesNearby: (...a: unknown[]) => { mockCalls.push(a); return mockState.value; } }));
const mockCalls: unknown[][] = [];
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useLocalSearchParams: () => mockParams }));
jest.mock('@/features/garage/useActiveBike', () => ({ useActiveBike: () => ({ fuelType: 'petrol' }) }));
jest.mock('@/features/places/PlacesMap', () => ({ PlacesMap: () => null }));

const origin = { lat: 33.7, lng: 73, acc: 12 };
const open = (id: string, name: string, hours: string | null): Place => ({ id, name, category: 'fuel', distanceM: 800, bearingDeg: 90, lat: 1, lng: 1, phone: null, address: null, openingHours: hours, source: 'osm', verifiedAt: '2026-10-01T00:00:00Z', partnerTier: null, emergency: false, note: null, confirmCount: 0, lastConfirmedAt: null, mine: false, checkinState: null, checkinAt: null });
const state = (over: Record<string, unknown>) => (mockState.value = { places: [], status: 'ready', savedAt: null, origin, retry: jest.fn(), ...over });

describe('Nearby tab', () => {
  beforeEach(() => { mockCalls.length = 0; delete mockParams.category; });

  it('shows the five categories, petrol first for a petrol bike, and the accuracy line', async () => {
    state({ places: [open('11111111-1111-4111-8111-111111111111', 'PSO', '24/7')] });
    await renderUI(<NearbyTab />);
    expect(screen.getAllByTestId(/^chip-/).map((n) => n.props.testID)).toEqual(['chip-fuel', 'chip-mechanic', 'chip-tyre', 'chip-ev', 'chip-hospital']);
    expect(screen.getByTestId('nearby-location')).toHaveTextContent(/accuracy 12 m/);
    expect(screen.getByText('PSO')).toBeTruthy();
    expect(screen.getByTestId('attribution')).toHaveTextContent(/OpenStreetMap/);
  });
  it('a category link (/nearby?category=tyre) selects that chip', async () => {
    mockParams.category = 'tyre';
    state({});
    await renderUI(<NearbyTab />);
    expect(mockCalls[0]).toEqual(['tyre', 10]);
  });
  it('tapping a chip and a radius asks for those', async () => {
    state({});
    await renderUI(<NearbyTab />);
    await fireEvent.press(screen.getByTestId('chip-hospital'));
    expect(mockCalls.at(-1)).toEqual(['hospital', 10]);
    await fireEvent.press(screen.getByRole('radio', { name: '25 km' }));
    expect(mockCalls.at(-1)).toEqual(['hospital', 25]);
  });
  it('empty result offers a wider search and the safety line', async () => {
    state({ places: [] });
    await renderUI(<NearbyTab />);
    expect(screen.getByText(/No petrol pump within 10 km/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('widen'));
    expect(mockCalls.at(-1)).toEqual(['fuel', 25]);
  });
  it('offline shows saved results with their age', async () => {
    state({ status: 'offline', savedAt: Date.now() - 2 * 3600_000, places: [open('11111111-1111-4111-8111-111111111111', 'PSO', null)] });
    await renderUI(<NearbyTab />);
    expect(screen.getByTestId('offline-banner')).toHaveTextContent('Showing results saved 2 h ago');
  });
  it('location off gives a way forward', async () => {
    state({ status: 'no-location', origin: null });
    await renderUI(<NearbyTab />);
    expect(screen.getByText('Turn on location to find places near you')).toBeTruthy();
    expect(screen.getByText('Open settings')).toBeTruthy();
  });
  it('loading shows placeholders, not an empty list', async () => {
    state({ status: 'loading' });
    await renderUI(<NearbyTab />);
    expect(screen.getByTestId('places-loading')).toBeTruthy();
    expect(screen.queryByTestId('places-empty')).toBeNull();
  });
  it('"hide closed" removes places known to be closed but keeps unknown ones', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-02T10:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    state({ places: [open('11111111-1111-4111-8111-111111111111', 'Open one', '24/7'), open('22222222-2222-4222-8222-222222222222', 'Shut one', 'Mo-Sa 20:00-23:00'), open('33333333-3333-4333-8333-333333333333', 'Unknown one', null)] });
    await renderUI(<NearbyTab />);
    expect(screen.getByText('Shut one')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('hide-closed'));
    expect(screen.queryByText('Shut one')).toBeNull();
    expect(screen.getByText('Open one')).toBeTruthy();
    expect(screen.getByText('Unknown one')).toBeTruthy();
    jest.useRealTimers();
  });
});
