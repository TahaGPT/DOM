import * as Notifications from 'expo-notifications';
import { onBeaconArrived, usePendingTell } from '../arrivalNotice';
import type { ActiveBeacon } from '../types';

jest.mock('@/lib/kv', () => {
  const m = new Map<string, string>();
  return { kv: { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k), getJson: (k: string, f: unknown) => (m.has(k) ? JSON.parse(m.get(k)!) : f), setJson: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)) } };
});
jest.mock('expo-notifications', () => ({ scheduleNotificationAsync: jest.fn(async () => 'id') }));
jest.mock('i18next', () => ({ t: (k: string, o?: Record<string, unknown>) => `${k}${o ? JSON.stringify(o) : ''}` }));

const mom = { name: 'Mom', phone: '+923001234567' };
const sara = { name: 'Sara', phone: '+923007654321' };
const a: ActiveBeacon = { id: 'b1', token: 't', destination: { lat: 1, lng: 2, label: 'Naran' }, recipients: [mom, sara], startedAt: '', expiresAt: '' };

beforeEach(() => { usePendingTell.getState().clear(); (Notifications.scheduleNotificationAsync as jest.Mock).mockClear(); });

describe('after arriving', () => {
  it('everyone chosen gets a WhatsApp button on Home, with a factual message ready', async () => {
    await onBeaconArrived(a);
    const p = usePendingTell.getState().pending!;
    expect(p.recipients).toEqual([mom, sara]);
    expect(p.message).toMatch(/^DOM: I reached Naran safely at \d{1,2}:\d{2} (AM|PM) ✓$/);
  });
  it('a notification reminds the rider, and tapping it opens the app', async () => {
    await onBeaconArrived(a);
    const c = (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls[0][0];
    expect(c.content.title).toContain('family.arrivedTitle');
    expect(c.content.data).toEqual({ route: '/' });
  });
  it('notifications being off does not lose the card', async () => {
    (Notifications.scheduleNotificationAsync as jest.Mock).mockRejectedValueOnce(new Error('off'));
    await onBeaconArrived(a);
    expect(usePendingTell.getState().pending).not.toBeNull();
  });
});
