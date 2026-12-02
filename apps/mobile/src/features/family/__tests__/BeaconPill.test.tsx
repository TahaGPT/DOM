import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { BeaconPill } from '../BeaconPill';
import { useBeacon } from '../store';

jest.mock('@/lib/kv', () => {
  const m = new Map<string, string>();
  return { kv: { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k), getJson: (k: string, f: unknown) => (m.has(k) ? JSON.parse(m.get(k)!) : f), setJson: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)) } };
});
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));
jest.mock('../api', () => ({ stopBeacon: jest.fn(async () => {}), extendBeacon: jest.fn(async () => '2026-12-11T05:00:00Z') }));

const live = { id: 'b1', token: 't', destination: { lat: 1, lng: 2, label: 'Naran' }, recipients: [{ name: 'Mom', phone: '+923001234567' }, { name: 'Sara', phone: '+923007654321' }], startedAt: '', expiresAt: new Date(Date.now() + 3600_000).toISOString() };

beforeEach(() => useBeacon.getState().clear());

describe('Beacon pill', () => {
  it('is not there when no beacon is live', async () => {
    await renderUI(<BeaconPill />);
    expect(screen.queryByTestId('beacon-pill')).toBeNull();
  });

  it('names who can see the ride, in words, and appears the moment a beacon starts', async () => {
    await renderUI(<BeaconPill />);
    await act(async () => { useBeacon.getState().set(live); });
    expect(screen.getByTestId('beacon-pill').props.accessibilityLabel).toBe('Family beacon on, sharing with Mom, Sara');
    expect(screen.getByText('BEACON · Mom, Sara', { includeHiddenElements: true })).toBeTruthy();
  });

  it('Stop ends it on the phone at once and tells the server', async () => {
    const api = jest.requireMock('../api');
    await renderUI(<BeaconPill />);
    await act(async () => { useBeacon.getState().set(live); });
    await fireEvent.press(screen.getByTestId('beacon-pill'));
    await fireEvent.press(screen.getByTestId('beacon-pill-stop'));
    await waitFor(() => expect(useBeacon.getState().active).toBeNull());
    expect(api.stopBeacon).toHaveBeenCalled();
    expect(screen.queryByTestId('beacon-pill')).toBeNull();
  });

  it('Extend moves the end time', async () => {
    await renderUI(<BeaconPill />);
    await act(async () => { useBeacon.getState().set(live); });
    await fireEvent.press(screen.getByTestId('beacon-pill'));
    await fireEvent.press(screen.getByTestId('beacon-pill-extend'));
    await waitFor(() => expect(useBeacon.getState().active?.expiresAt).toBe('2026-12-11T05:00:00Z'));
  });
});
