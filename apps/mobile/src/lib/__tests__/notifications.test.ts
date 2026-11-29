import { AndroidImportance } from 'expo-notifications';
import {
  ensureNotificationChannels,
  extractNotificationRoute,
  handleNotificationTap,
  syncPushToken,
} from '../notifications';

describe('notifications routing', () => {
  it('navigates when data.route is a valid app route or dom.app link', () => {
    const navigate = jest.fn();
    const handled = handleNotificationTap(
      {
        actionIdentifier: 'default',
        notification: {
          date: 0,
          request: {
            identifier: '1',
            trigger: null,
            content: { title: 'Ride', body: 'Starting', data: { route: '/event/42' }, sound: null, badge: null, subtitle: null },
          },
        },
      } as never,
      navigate,
    );
    expect(handled).toBe(true);
    expect(navigate).toHaveBeenCalledWith('/event/42');
    expect(extractNotificationRoute({ route: 'https://dom.app/r/XY99' })).toBe('/event/by-code/XY99');
  });

  it('ignores external or missing data.route payloads', () => {
    const navigate = jest.fn();
    expect(extractNotificationRoute({})).toBeNull();
    expect(extractNotificationRoute({ route: 'https://evil.test/steal' })).toBe('/');
    expect(handleNotificationTap(null, navigate)).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('syncPushToken', () => {
  it('upserts once per token change and skips duplicate syncs', async () => {
    let cached: string | null = null;
    const upsertToken = jest.fn().mockResolvedValue(undefined);
    const deps = {
      getLastToken: () => cached,
      setLastToken: (_uid: string, t: string) => {
        cached = t;
      },
      upsertToken,
    };

    expect(await syncPushToken('user-1', 'ExponentPushToken[abc]', 'android', deps)).toBe(true);
    expect(upsertToken).toHaveBeenCalledTimes(1);
    expect(upsertToken).toHaveBeenCalledWith({
      user_id: 'user-1',
      token: 'ExponentPushToken[abc]',
      platform: 'android',
    });

    // Same token again → no-op
    expect(await syncPushToken('user-1', 'ExponentPushToken[abc]', 'android', deps)).toBe(false);
    expect(upsertToken).toHaveBeenCalledTimes(1);

    // Rotated token → upserted
    expect(await syncPushToken('user-1', 'ExponentPushToken[xyz]', 'android', deps)).toBe(true);
    expect(upsertToken).toHaveBeenCalledTimes(2);
  });
});

describe('ensureNotificationChannels', () => {
  it('never sends undefined options (Android turns them into null and crashes) and survives a failing channel', async () => {
    const calls: [string, Record<string, unknown>][] = [];
    const setNotificationChannelAsync = jest.fn(async (id: string, input: Record<string, unknown>) => {
      calls.push([id, input]);
      if (id === 'ride_alerts') throw new Error('native NPE');
    });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await ensureNotificationChannels('android', { setNotificationChannelAsync });
    warn.mockRestore();
    expect(calls.map(([id]) => id)).toEqual(['default', 'ride_alerts', 'sos_critical']);
    for (const [, input] of calls) expect(Object.values(input)).not.toContain(undefined);
    expect(calls[0]![1]).toEqual({ name: 'General', importance: AndroidImportance.DEFAULT });
  });

  it('creates default, ride_alerts (high) and sos_critical (max + bypassDnd) on Android only', async () => {
    const setNotificationChannelAsync = jest.fn().mockResolvedValue(null);
    await ensureNotificationChannels('ios', { setNotificationChannelAsync });
    expect(setNotificationChannelAsync).not.toHaveBeenCalled();

    await ensureNotificationChannels('android', { setNotificationChannelAsync });
    expect(setNotificationChannelAsync).toHaveBeenCalledTimes(3);
    expect(setNotificationChannelAsync).toHaveBeenCalledWith(
      'default',
      expect.objectContaining({ importance: AndroidImportance.DEFAULT }),
    );
    expect(setNotificationChannelAsync).toHaveBeenCalledWith(
      'ride_alerts',
      expect.objectContaining({ importance: AndroidImportance.HIGH }),
    );
    expect(setNotificationChannelAsync).toHaveBeenCalledWith(
      'sos_critical',
      expect.objectContaining({ importance: AndroidImportance.MAX, bypassDnd: true }),
    );
  });
});

