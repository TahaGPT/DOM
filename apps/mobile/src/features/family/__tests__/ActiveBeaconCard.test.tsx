import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { renderUI } from '@test/render';
import { ActiveBeaconCard } from '../ActiveBeaconCard';
import { useBeacon } from '../store';

jest.mock('@/lib/kv', () => {
  const m = new Map<string, string>();
  return { kv: { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k), getJson: (k: string, f: unknown) => (m.has(k) ? JSON.parse(m.get(k)!) : f), setJson: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)) } };
});
jest.mock('@/lib/env', () => ({ config: { liveBaseUrl: 'https://dom.example' } }));
jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));
jest.mock('../api', () => ({ stopBeacon: jest.fn(async () => {}), extendBeacon: jest.fn(async () => null) }));

const live = { id: 'b1', token: 'tok-aaaaaaaaaaaaaaaa', destination: { lat: 1, lng: 2, label: 'Naran' }, recipients: [{ name: 'Mom', phone: '+923001234567' }, { name: 'Sara', phone: '+923007654321' }], startedAt: '', expiresAt: new Date(Date.now() + 3600_000).toISOString() };

beforeEach(() => { useBeacon.getState().clear(); jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never); });
afterEach(() => jest.restoreAllMocks());

describe('The live beacon card', () => {
  it('offers a WhatsApp button for each person with the link in the message, and Stop', async () => {
    await renderUI(<ActiveBeaconCard />);
    await act(async () => { useBeacon.getState().set(live); });
    expect(screen.getByText('Send them the link')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('wa-1'));
    const url = (Linking.openURL as jest.Mock).mock.calls[0][0] as string;
    expect(url.startsWith('https://wa.me/923007654321?text=')).toBe(true);
    expect(decodeURIComponent(url)).toContain("I'm sharing my ride to Naran with you. Follow along here: https://dom.example/beacon.html?t=tok-aaaaaaaaaaaaaaaa");
    await fireEvent.press(screen.getByTestId('beacon-stop'));
    await waitFor(() => expect(useBeacon.getState().active).toBeNull());
  });
});
