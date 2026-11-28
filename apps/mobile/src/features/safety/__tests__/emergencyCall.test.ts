import { emergencyCall } from '../emergencyCall';

describe('emergencyCall (F3.4)', () => {
  const settingsAutoDial = { autoDialOptIn: true, mode: 'auto' as const, customNumber: '' };

  it('Android opted-in calls placeCall once and speaks', async () => {
    const placeCall = jest.fn(async () => 'placed' as const);
    const speak = jest.fn();

    const out = await emergencyCall(
      {
        lat: 33.7077,
        lng: 73.0501,
        settings: settingsAutoDial,
        env: 'dev',
        testNumber: '+923000000001',
      },
      { platform: 'android', placeCall, speak },
    );

    expect(placeCall).toHaveBeenCalledTimes(1);
    expect(placeCall).toHaveBeenCalledWith('+923000000001');
    expect(speak).toHaveBeenCalledWith('Calling +923000000001 now');
    expect(out.placed).toBe(true);
    expect(out.fallbackToUi).toBe(false);
    expect(out.status).toBe('delivered');
  });

  it('Android with denied permission falls back to UI and logs no_permission', async () => {
    const placeCall = jest.fn(async () => 'no_permission' as const);

    const out = await emergencyCall(
      {
        lat: 33.7077,
        lng: 73.0501,
        settings: settingsAutoDial,
        env: 'dev',
        testNumber: '+923000000001',
      },
      { platform: 'android', placeCall, speak: jest.fn() },
    );

    expect(out.placed).toBe(false);
    expect(out.fallbackToUi).toBe(true);
    expect(out.status).toBe('failed');
    expect(out.detail).toBe('no_permission');
  });

  it('iOS never calls placeCall and falls back to UI button', async () => {
    const placeCall = jest.fn(async () => 'placed' as const);

    const out = await emergencyCall(
      {
        lat: 33.7077,
        lng: 73.0501,
        settings: settingsAutoDial,
        env: 'dev',
        testNumber: '+923000000001',
      },
      { platform: 'ios', placeCall, speak: jest.fn() },
    );

    expect(placeCall).not.toHaveBeenCalled();
    expect(out.placed).toBe(false);
    expect(out.fallbackToUi).toBe(true);
    expect(out.detail).toBe('tap_to_call');
  });
});

