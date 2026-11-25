import { isStateOnline } from '../netinfo';

describe('connectivity', () => {
  it('connected + reachable (or not yet checked) counts as online', () => {
    expect(isStateOnline({ isConnected: true, isInternetReachable: true })).toBe(true);
    expect(isStateOnline({ isConnected: true, isInternetReachable: null })).toBe(true);
  });
  it('disconnected, or connected with no internet (captive portal / no data), counts as offline', () => {
    expect(isStateOnline({ isConnected: false, isInternetReachable: null })).toBe(false);
    expect(isStateOnline({ isConnected: true, isInternetReachable: false })).toBe(false);
    expect(isStateOnline({ isConnected: null, isInternetReachable: null })).toBe(false);
  });
});
