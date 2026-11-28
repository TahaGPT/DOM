import {
  isAvailable,
  mapNativeResult,
  placeCall,
  setNativeAutoDialForTests,
} from '../src';

describe('auto-dial bindings (F3.4)', () => {
  afterEach(() => {
    setNativeAutoDialForTests(null);
  });

  it('maps native result codes cleanly', () => {
    expect(mapNativeResult('placed')).toBe('placed');
    expect(mapNativeResult('no_permission')).toBe('no_permission');
    expect(mapNativeResult('unavailable')).toBe('unavailable');
    expect(mapNativeResult('error')).toBe('error');
    expect(mapNativeResult('unexpected')).toBe('error');
  });

  it('invokes native placeCall and forwards result', async () => {
    setNativeAutoDialForTests({
      isAvailable: () => true,
      placeCall: async () => 'placed',
    });

    expect(isAvailable()).toBe(true);
    expect(await placeCall('+92 300 0000001')).toBe('placed');
  });

  it('returns unavailable when native module reports unavailable', async () => {
    setNativeAutoDialForTests({
      isAvailable: () => false,
      placeCall: async () => 'placed',
    });

    expect(isAvailable()).toBe(false);
    expect(await placeCall('1122')).toBe('unavailable');
  });
});

