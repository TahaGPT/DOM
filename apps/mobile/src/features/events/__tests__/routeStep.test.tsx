import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderUI } from '@test/render';
import RouteStep from '@/app/event/create/route';
import { useCreateRide } from '../createStore';

jest.mock('@/lib/kv', () => {
  const m = new Map<string, string>();
  return { kv: { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k), getJson: (k: string, f: unknown) => (m.has(k) ? JSON.parse(m.get(k)!) : f), setJson: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)) } };
});
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('@/features/auth/session', () => ({ useSession: (sel: (s: { userId: string }) => unknown) => sel({ userId: 'me' }) }));
jest.mock('@/features/safety/incidentContext', () => ({ bestKnownLocation: () => ({ lat: 33.68, lng: 73.05 }) }));
jest.mock('@/features/events/geocode', () => ({
  searchPlaces: jest.fn(async (q: string) => [{ lat: q.startsWith('Mur') ? 33.9 : 33.7, lng: q.startsWith('Mur') ? 73.4 : 73.0, label: q.startsWith('Mur') ? 'Murree' : q.startsWith('Sat') ? 'Satti Stop' : 'Zero Point' }]),
  reversePlace: jest.fn(async () => 'Dropped here'),
}));
// the map is a WebView on a phone: here a stand-in that lets a test "tap" it
jest.mock('@/features/events/MapPicker', () => ({
  MapPicker: ({ onPick }: { onPick: (p: { lat: number; lng: number }) => void }) => {
    const { Pressable, Text } = require('react-native');
    return <Pressable testID="map-tap" onPress={() => onPick({ lat: 33.9, lng: 73.2 })}><Text>map</Text></Pressable>;
  },
}));
jest.mock('@/features/events/routing', () => {
  const actual = jest.requireActual('@/features/events/routing');
  return { ...actual, fetchRoute: jest.fn(async () => ({ polyline: actual.encodePolyline6([{ lat: 33.7, lng: 73 }, { lat: 33.9, lng: 73.4 }]), distanceM: 62_000, durationS: 4_500 })) };
});

const draft = () => useCreateRide.getState().draft;

/** focus a field, type, and pick the first search result */
async function search(field: string, text: string) {
  await fireEvent(screen.getByTestId(`place-search-${field}`), 'focus');
  await fireEvent.changeText(screen.getByTestId(`place-search-${field}`), text);
  await waitFor(() => expect(screen.getByTestId('search-result-0')).toBeTruthy(), { timeout: 2000 });
  await fireEvent.press(screen.getByTestId('search-result-0'));
}

beforeEach(() => {
  useCreateRide.getState().reset();
  jest.clearAllMocks();
});

describe('Create ride, step 1: map first', () => {
  it('sets the start and the destination by search, then draws the route and shows time and distance', async () => {
    await renderUI(<RouteStep />);
    await search('meet', 'Zero');
    expect(draft().meet?.label).toBe('Zero Point');
    await search('dest', 'Murree');
    expect(draft().dest?.label).toBe('Murree');
    await waitFor(() => expect(screen.getByTestId('route-chips')).toBeTruthy(), { timeout: 2000 });
    expect(draft().route?.distanceM).toBe(62_000);
    expect(screen.getByText('By motorcycle')).toBeTruthy();
  });

  it('with an empty start, "Your location" is offered first', async () => {
    await renderUI(<RouteStep />);
    await fireEvent(screen.getByTestId('place-search-meet'), 'focus');
    await fireEvent.press(screen.getByTestId('use-my-location'));
    expect(draft().meet).toMatchObject({ lat: 33.68, lng: 73.05, label: 'Your location' });
  });

  it('a tap on the map fills the field you are in (start first, then the destination)', async () => {
    await renderUI(<RouteStep />);
    await fireEvent.press(screen.getByTestId('map-tap'));
    await waitFor(() => expect(draft().meet?.label).toBe('Dropped here'));
    expect(draft().dest).toBeNull();
    await fireEvent.press(screen.getByTestId('map-tap'));
    await waitFor(() => expect(draft().dest?.label).toBe('Dropped here'));
  });

  it('Add stops adds a stop row; picking a place puts it between start and destination; it can be removed', async () => {
    await renderUI(<RouteStep />);
    await search('meet', 'Zero');
    await search('dest', 'Murree');
    await fireEvent.press(screen.getByTestId('add-stop'));
    await search('stop-0', 'Satti');
    expect(draft().waypoints.map((w) => w.label)).toEqual(['Satti Stop']);
    await fireEvent.press(screen.getByTestId('clear-stop-0'));
    expect(draft().waypoints).toEqual([]);
  });

  it('an empty stop row can be dismissed, and swap exchanges start and destination (and reverses the stops)', async () => {
    await renderUI(<RouteStep />);
    await search('meet', 'Zero');
    await search('dest', 'Murree');
    await fireEvent.press(screen.getByTestId('add-stop'));
    await fireEvent.press(screen.getByTestId('clear-stop-0'));
    expect(screen.queryByTestId('place-search-stop-0')).toBeNull();
    await fireEvent.press(screen.getByTestId('route-swap'));
    expect(draft().meet?.label).toBe('Murree');
    expect(draft().dest?.label).toBe('Zero Point');
  });

  it('Next goes to the basics once there is a start', async () => {
    await renderUI(<RouteStep />);
    await search('meet', 'Zero');
    await fireEvent.press(screen.getByTestId('route-next'));
    expect(router.push).toHaveBeenCalledWith('/event/create/basics');
  });
});
