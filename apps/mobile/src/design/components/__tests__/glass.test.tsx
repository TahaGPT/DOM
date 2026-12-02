import { act } from '@testing-library/react-native';
import { glassActive, GLASS_KEY, useGlassPref, usesSolidBackground } from '../../glass';

jest.mock('@/lib/kv', () => {
  const m = new Map<string, string>();
  return { kv: { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k), getJson: (k: string, f: unknown) => (m.has(k) ? JSON.parse(m.get(k)!) : f), setJson: (k: string, v: unknown) => void m.set(k, JSON.stringify(v)) } };
});

describe('where glass is used', () => {
  const on = { theme: 'dark' as const, enabled: true, reduceTransparency: false, segments: ['(tabs)'] as string[] };

  it('on in the dark theme on ordinary screens', () => expect(glassActive(on)).toBe(true));
  it('never in Sun mode (direct sunlight needs solid contrast)', () => expect(glassActive({ ...on, theme: 'sun' })).toBe(false));
  it('off when the rider turns it off, and when iOS Reduce Transparency is on', () => {
    expect(glassActive({ ...on, enabled: false })).toBe(false);
    expect(glassActive({ ...on, reduceTransparency: true })).toBe(false);
  });
  it('never on RideMode, the ride recording screen, or any SOS screen', () => {
    for (const segments of [['ride', 'ridemode'], ['ride', 'recording'], ['sos', 'countdown'], ['sos', 'manual'], ['sos', 'status', '[incidentId]']]) {
      expect(usesSolidBackground(segments)).toBe(true);
      expect(glassActive({ ...on, segments })).toBe(false);
    }
  });
  it('but the ride set-up and summary screens are ordinary glass screens', () => {
    expect(usesSolidBackground(['ride', 'pre-ride'])).toBe(false);
    expect(usesSolidBackground(['ride', 'summary', '[localId]'])).toBe(false);
    expect(usesSolidBackground(['(tabs)', 'nearby'])).toBe(false);
  });
});

describe('the glass preference', () => {
  it('defaults to on, is remembered, and can be switched off', () => {
    expect(useGlassPref.getState().enabled).toBe(true);
    act(() => useGlassPref.getState().set(false));
    expect(useGlassPref.getState().enabled).toBe(false);
    act(() => useGlassPref.getState().set(true));
    expect(useGlassPref.getState().enabled).toBe(true);
  });
  it('is stored under its own key', () => expect(GLASS_KEY).toBe('pref.glass'));
});
