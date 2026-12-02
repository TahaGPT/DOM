import { arrivedMessage, beaconUrl, startMessage, whatsappLink } from '../messages';

jest.mock('@/lib/env', () => ({ config: { liveBaseUrl: 'https://dom.example' } }));

describe('messages the rider sends', () => {
  it('the link opens the beacon page with the token', () => {
    expect(beaconUrl('ab-_cd')).toBe('https://dom.example/beacon.html?t=ab-_cd');
  });
  it('the start message names the destination when there is one, in the rider\'s own voice', () => {
    expect(startMessage({ lat: 1, lng: 2, label: 'Naran' }, 'https://x/y')).toBe("I'm sharing my ride to Naran with you. Follow along here: https://x/y");
    expect(startMessage(null, 'https://x/y')).toBe("I'm sharing my ride with you. Follow along here: https://x/y");
  });
  it('the fallback arrival text is factual: where and when, with a 12-hour clock', () => {
    expect(arrivedMessage({ lat: 1, lng: 2, label: 'Naran' }, new Date(2026, 11, 10, 15, 36))).toBe('DOM: I reached Naran safely at 3:36 PM ✓');
    expect(arrivedMessage(null, new Date(2026, 11, 10, 0, 5))).toBe('DOM: I reached my destination safely at 12:05 AM ✓');
  });
  it('a WhatsApp link needs digits only, and the text is URL-encoded', () => {
    expect(whatsappLink('+92 300-1234567', 'a b&c')).toBe('https://wa.me/923001234567?text=a%20b%26c');
  });
});
