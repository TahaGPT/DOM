import {
  applicableOnboardingPermissions,
  getPermissionStatus,
  requestPermission,
  type PermissionAdapters,
} from '../permissions';

function makeAdapters(platform: string): PermissionAdapters {
  return {
    platform,
    location: {
      getForeground: jest.fn().mockResolvedValue({ granted: true, status: 'granted' }),
      requestForeground: jest.fn().mockResolvedValue({ granted: true, status: 'granted' }),
      getBackground: jest.fn().mockResolvedValue({ granted: false, status: 'denied', canAskAgain: false }),
      requestBackground: jest.fn().mockResolvedValue({ granted: false, status: 'denied', canAskAgain: false }),
    },
    motion: {
      isAvailable: jest.fn().mockResolvedValue(true),
      getPermissions: jest.fn().mockResolvedValue({ granted: false, status: 'undetermined' }),
      requestPermissions: jest.fn().mockResolvedValue({ granted: true, status: 'granted' }),
    },
    notifications: {
      getPermissions: jest.fn().mockResolvedValue({ granted: true, status: 'granted' }),
      requestPermissions: jest.fn().mockResolvedValue({ granted: true, status: 'granted' }),
    },
    contacts: {
      getPermissions: jest.fn().mockResolvedValue({ granted: false, status: 'undetermined' }),
      requestPermissions: jest.fn().mockResolvedValue({ granted: true, status: 'granted' }),
    },
    callPhone: {
      check: jest.fn().mockResolvedValue(false),
      request: jest.fn().mockResolvedValue('granted'),
    },
    openSettings: jest.fn().mockResolvedValue(undefined),
  };
}

describe('permissions utility', () => {
  it('marks callPhone unavailable on iOS and applicable on Android', async () => {
    expect(applicableOnboardingPermissions('ios')).not.toContain('callPhone');
    expect(applicableOnboardingPermissions('android')).toContain('callPhone');

    const ios = makeAdapters('ios');
    expect(await getPermissionStatus('callPhone', ios)).toBe('unavailable');
    expect(await requestPermission('callPhone', ios)).toBe('unavailable');

    const android = makeAdapters('android');
    expect(await getPermissionStatus('callPhone', android)).toBe('undetermined');
    expect(await requestPermission('callPhone', android)).toBe('granted');
  });

  it('maps motion per platform (iOS asks runtime permission, Android uses sensor availability)', async () => {
    const ios = makeAdapters('ios');
    expect(await getPermissionStatus('motion', ios)).toBe('undetermined');
    expect(await requestPermission('motion', ios)).toBe('granted');

    const android = makeAdapters('android');
    expect(await getPermissionStatus('motion', android)).toBe('granted');
    expect(applicableOnboardingPermissions('android')).not.toContain('motion');
    expect(applicableOnboardingPermissions('ios')).toContain('motion');
  });

  it('maps location foreground and background statuses cleanly', async () => {
    const android = makeAdapters('android');
    expect(await getPermissionStatus('locationForeground', android)).toBe('granted');
    expect(await getPermissionStatus('locationBackground', android)).toBe('denied');
  });
});

