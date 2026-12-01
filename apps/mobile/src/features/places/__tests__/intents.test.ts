import { callUrl, navigationUrls } from '../intents';

describe('intents', () => {
  it('call uses tel:', () => expect(callUrl('+923001234567')).toBe('tel:+923001234567'));
  it('Android: Google Maps navigation first, then geo, then the web', () => {
    const u = navigationUrls('android', 33.7, 73.05);
    expect(u[0]).toBe('google.navigation:q=33.7,73.05&mode=l');
    expect(u[1]).toMatch(/^geo:/);
    expect(u[2]).toMatch(/^https:\/\/www\.google\.com\/maps\/dir/);
  });
  it('iOS: Google Maps app, then Apple Maps, then the web', () => {
    const u = navigationUrls('ios', 33.7, 73.05);
    expect(u[0]).toMatch(/^comgooglemaps:\/\//);
    expect(u[1]).toMatch(/^https:\/\/maps\.apple\.com/);
    expect(u).toHaveLength(3);
  });
  it('web: the web link only, asking for two-wheeler directions', () => {
    const u = navigationUrls('web', 1, 2);
    expect(u).toHaveLength(1);
    expect(u[0]).toContain('travelmode=two-wheeler');
  });
});
