import { resolveEmergencyNumber } from '../emergencyNumber';

describe('resolveEmergencyNumber (F3.4)', () => {
  const m2Point = { lat: 32.92, lng: 72.711 };
  const cityPoint = { lat: 33.7077, lng: 73.0501 }; // Blue Area Islamabad

  it('always resolves to TEST_EMERGENCY_NUMBER in non-prod builds even with a custom number set', () => {
    const res = resolveEmergencyNumber({
      location: m2Point,
      settings: { mode: 'custom', customNumber: '115' },
      env: 'dev',
      testNumber: '+923000000001',
    });
    expect(res.isTest).toBe(true);
    expect(res.number).toBe('+923000000001');
    expect(res.reason).toBe('test_build');
  });

  it('in prod resolves custom > motorway (130) > default (1122)', () => {
    const custom = resolveEmergencyNumber({
      location: m2Point,
      settings: { mode: 'custom', customNumber: '115' },
      env: 'prod',
      testNumber: '+923000000001',
    });
    expect(custom.isTest).toBe(false);
    expect(custom.number).toBe('115');
    expect(custom.reason).toBe('custom');

    const motorway = resolveEmergencyNumber({
      location: m2Point,
      settings: { mode: 'auto', customNumber: '' },
      env: 'prod',
      testNumber: '+923000000001',
    });
    expect(motorway.isTest).toBe(false);
    expect(motorway.number).toBe('130');
    expect(motorway.reason).toBe('motorway');
    expect(motorway.motorwayName).toBe('M-2');

    const city = resolveEmergencyNumber({
      location: cityPoint,
      settings: { mode: 'auto', customNumber: '' },
      env: 'prod',
      testNumber: '+923000000001',
    });
    expect(city.isTest).toBe(false);
    expect(city.number).toBe('1122');
    expect(city.reason).toBe('default');
    expect(city.motorwayName).toBeNull();
  });
});

