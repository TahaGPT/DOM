import { emergencyNumber, parseAppEnv, type AppEnv } from '../env';

const NON_PROD: AppEnv[] = ['local', 'dev', 'study'];
const TEST = '+923001234567';

describe('emergency-number guard (safety-critical)', () => {
  it.each(NON_PROD)('in %s, every service resolves to the TEST number — never 1122/130/115/15', (env) => {
    for (const service of ['rescue', 'motorway', 'ambulance_edhi', 'police'] as const) {
      const r = emergencyNumber(service, 'PK', env, TEST);
      expect(r.number).toBe(TEST);
      expect(r.isTest).toBe(true);
      expect(['1122', '130', '115', '15']).not.toContain(r.number);
    }
  });

  it('in a non-prod build with NO test number configured, returns null (nothing to dial) instead of a real number', () => {
    expect(emergencyNumber('rescue', 'PK', 'dev', null)).toEqual({ number: null, isTest: true, service: 'rescue' });
  });

  it('only prod returns real numbers: 1122 rescue, 130 motorway, 115 Edhi, 15 police', () => {
    expect(emergencyNumber('rescue', 'PK', 'prod', TEST)).toEqual({ number: '1122', isTest: false, service: 'rescue' });
    expect(emergencyNumber('motorway', 'PK', 'prod', TEST).number).toBe('130');
    expect(emergencyNumber('ambulance_edhi', 'PK', 'prod', TEST).number).toBe('115');
    expect(emergencyNumber('police', 'PK', 'prod', TEST).number).toBe('15');
  });

  it('defaults to the build environment, which is non-prod in tests', () => {
    expect(emergencyNumber().isTest).toBe(true);
  });
});

describe('parseAppEnv', () => {
  it('accepts the known environments', () => {
    expect(parseAppEnv('dev')).toBe('dev');
    expect(parseAppEnv('study')).toBe('study');
    expect(parseAppEnv('prod')).toBe('prod');
  });
  it.each([undefined, null, '', 'production', 'PROD', 'staging'])('treats %p as local (fail safe: never prod by accident)', (v) => {
    expect(parseAppEnv(v)).toBe('local');
  });
});
