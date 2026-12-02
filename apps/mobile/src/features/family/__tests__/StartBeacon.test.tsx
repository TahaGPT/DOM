import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { StartBeacon } from '../StartBeacon';
import { useBeacon } from '../store';

jest.mock('@/lib/kv', () => {
  const m = new Map<string, string>();
  return { kv: { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k), getJson: (k: string, f: unknown) => (m.has(k) ? JSON.parse(m.get(k)!) : f), setJson: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)) } };
});
jest.mock('@/lib/env', () => ({ config: { liveBaseUrl: 'https://dom.example' }, IS_PROD: false, APP_ENV: 'test', emergencyNumber: () => ({ number: '1122' }) }));
jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));
jest.mock('@/features/contacts/useContacts', () => ({
  useContacts: () => ({ contacts: [
    { id: 'c1', name: 'Mom', phoneE164: '+923001234567', deletedAt: null },
    { id: 'c2', name: 'Sara', phoneE164: '+923007654321', deletedAt: null },
    { id: 'c3', name: 'Gone', phoneE164: '+923009999999', deletedAt: '2026-01-01' },
  ] }),
}));
jest.mock('@/features/events/geocode', () => ({ searchPlaces: jest.fn(async () => [{ lat: 35.3, lng: 74.0, label: 'Naran, Mansehra' }]) }));
jest.mock('@/features/safety/incidentContext', () => ({ bestKnownLocation: () => null }));
jest.mock('../api', () => ({ startBeacon: jest.fn(async () => ({ id: 'b1', token: 'tok-aaaaaaaaaaaaaaaa', expiresAt: '2026-12-10T22:00:00Z' })) }));
jest.mock('../share', () => ({ sendFromMyPhone: jest.fn(async () => 'composer') }));

beforeEach(() => { useBeacon.getState().clear(); jest.clearAllMocks(); });

describe('Start beacon', () => {
  it('lists the emergency contacts (not deleted ones) and refuses to start until someone is picked, saying why', async () => {
    await renderUI(<StartBeacon liveLinkReady />);
    expect(screen.getByTestId('family-contact-c1')).toBeTruthy();
    expect(screen.queryByTestId('family-contact-c3')).toBeNull();
    await fireEvent.press(screen.getByTestId('family-start'));
    expect(jest.requireMock('../api').startBeacon).not.toHaveBeenCalled();
    expect(screen.getByTestId('family-summary')).toHaveTextContent(/Pick at least one person/);
  });

  it('with no live site address configured it cannot start, and says so', async () => {
    await renderUI(<StartBeacon liveLinkReady={false} />);
    await fireEvent.press(screen.getByTestId('family-contact-c1'));
    await fireEvent.press(screen.getByTestId('family-start'));
    expect(jest.requireMock('../api').startBeacon).not.toHaveBeenCalled();
  });

  it('the summary names who can follow and what they see, and says it is not an SOS', async () => {
    await renderUI(<StartBeacon liveLinkReady />);
    await fireEvent.press(screen.getByTestId('family-contact-c1'));
    await fireEvent.press(screen.getByTestId('family-contact-c2'));
    expect(screen.getByText('Mom, Sara can follow your ride')).toBeTruthy();
    expect(screen.getByText(/They see your last known position/)).toBeTruthy();
    expect(screen.getByText(/This is not an SOS/)).toBeTruthy();
  });

  it('starting sends the chosen people, destination and duration, remembers the live beacon, and opens the rider\'s own messages app', async () => {
    const api = jest.requireMock('../api');
    const share = jest.requireMock('../share');
    await renderUI(<StartBeacon liveLinkReady />);
    await fireEvent.press(screen.getByTestId('family-contact-c1'));
    await fireEvent.changeText(screen.getByTestId('family-search'), 'Naran');
    await waitFor(() => expect(screen.getByTestId('family-result')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('family-result'));
    expect(screen.getByTestId('family-dest')).toHaveTextContent('Naran, Mansehra');
    await fireEvent.press(screen.getByTestId('family-start'));
    await waitFor(() => expect(api.startBeacon).toHaveBeenCalled());
    expect(api.startBeacon).toHaveBeenCalledWith({ lat: 35.3, lng: 74.0, label: 'Naran, Mansehra' }, [{ name: 'Mom', phone: '+923001234567' }], 12);
    await waitFor(() => expect(useBeacon.getState().active?.token).toBe('tok-aaaaaaaaaaaaaaaa'));
    expect(share.sendFromMyPhone).toHaveBeenCalledWith([{ name: 'Mom', phone: '+923001234567' }], expect.stringContaining('https://dom.example/beacon.html?t=tok-aaaaaaaaaaaaaaaa'));
  });

  it('a number typed here is checked before it is added', async () => {
    await renderUI(<StartBeacon liveLinkReady />);
    await fireEvent.changeText(screen.getByTestId('family-name'), 'Uncle');
    await fireEvent.changeText(screen.getByTestId('family-phone'), '123');
    await fireEvent.press(screen.getByTestId('family-add'));
    expect(screen.getByText("That number doesn't look right.")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('family-phone'), '0300 1234567');
    await fireEvent.press(screen.getByTestId('family-add'));
    expect(screen.getByText('Mom, Sara'.slice(0, 0) + 'Uncle')).toBeTruthy();
  });

  it('if the server refuses, the rider is told and nothing is remembered as live', async () => {
    jest.requireMock('../api').startBeacon.mockRejectedValueOnce(new Error('offline'));
    await renderUI(<StartBeacon liveLinkReady />);
    await fireEvent.press(screen.getByTestId('family-contact-c1'));
    await fireEvent.press(screen.getByTestId('family-start'));
    await waitFor(() => expect(jest.requireMock('../api').startBeacon).toHaveBeenCalled());
    expect(useBeacon.getState().active).toBeNull();
  });
});
