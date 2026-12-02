import * as Notifications from 'expo-notifications';
import { onBeaconArrived, peopleToTell, usePendingTell } from '../arrivalNotice';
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

describe('who still needs telling', () => {
  it('nobody, when the server texted everyone', () => expect(peopleToTell(a, { smsAvailable: true, sent: 2, failed: 0, results: [{ name: 'Mom', ok: true }, { name: 'Sara', ok: true }] })).toEqual([]));
  it('only the ones whose text failed', () => expect(peopleToTell(a, { smsAvailable: true, sent: 1, failed: 1, results: [{ name: 'Mom', ok: true }, { name: 'Sara', ok: false }] })).toEqual([sara]));
  it('everyone, when the server could not send at all (no SMS service, or no answer)', () => {
    expect(peopleToTell(a, { smsAvailable: false, sent: 0, failed: 0 })).toEqual([mom, sara]);
    expect(peopleToTell(a, null)).toEqual([mom, sara]);
  });
  it('nobody, when a retry finds the message was already sent', () => expect(peopleToTell(a, { smsAvailable: true, sent: 0, failed: 0, already: true })).toEqual([]));
});

describe('after arriving', () => {
  it('everyone told: a notification says so and no card appears on Home', async () => {
    await onBeaconArrived(a, { smsAvailable: true, sent: 2, failed: 0, results: [] });
    expect(usePendingTell.getState().pending).toBeNull();
    expect((Notifications.scheduleNotificationAsync as jest.Mock).mock.calls[0][0].content.body).toContain('family.arrivedToldBody');
  });
  it('could not send: a card offers to send it from the rider\'s own phone, with a factual message', async () => {
    await onBeaconArrived(a, { smsAvailable: false, sent: 0, failed: 0 });
    const p = usePendingTell.getState().pending!;
    expect(p.recipients).toEqual([mom, sara]);
    expect(p.message).toMatch(/^DOM: I reached Naran safely at \d{1,2}:\d{2} (AM|PM) ✓$/);
    expect((Notifications.scheduleNotificationAsync as jest.Mock).mock.calls[0][0].content.body).toContain('family.arrivedTellBody');
  });
  it('notifications being off does not lose the card', async () => {
    (Notifications.scheduleNotificationAsync as jest.Mock).mockRejectedValueOnce(new Error('off'));
    await onBeaconArrived(a, null);
    expect(usePendingTell.getState().pending).not.toBeNull();
  });
});
