import { consumePendingLink, peekPendingLink, resolveAppLink, savePendingLink } from '../linking';
import { kv } from '../kv';

describe('resolveAppLink', () => {
  it('routes /r/AB12CD (path, universal link and custom scheme) to /event/by-code/AB12CD', () => {
    expect(resolveAppLink('/r/AB12CD')).toEqual({ kind: 'route', route: '/event/by-code/AB12CD' });
    expect(resolveAppLink('https://dom.app/r/AB12CD')).toEqual({ kind: 'route', route: '/event/by-code/AB12CD' });
    expect(resolveAppLink('dom://r/AB12CD')).toEqual({ kind: 'route', route: '/event/by-code/AB12CD' });
  });

  it('routes /l/token to the live tracking web page', () => {
    // no EXPO_PUBLIC_LIVE_BASE_URL in tests: live links fall back to Home instead of a dead domain
    expect(resolveAppLink('/l/token')).toEqual({ kind: 'route', route: '/' });
    expect(resolveAppLink('https://dom.app/l/tok_123')).toEqual({ kind: 'route', route: '/' });
    expect(resolveAppLink('dom://l/tok_123')).toEqual({ kind: 'route', route: '/' });
  });

  it('routes /e/:id and dom://event/:id to /event/:id', () => {
    expect(resolveAppLink('/e/ride-99')).toEqual({ kind: 'route', route: '/event/ride-99' });
    expect(resolveAppLink('dom://event/ride-99')).toEqual({ kind: 'route', route: '/event/ride-99' });
  });

  it.each([
    '',
    '   ',
    '/unknown/page',
    'https://evil.example.com/r/AB12CD',
    'javascript:alert(1)',
    'dom://r/bad..path',
  ])('falls back safely to Home for unknown or untrusted input %p', (input) => {
    expect(resolveAppLink(input)).toEqual({ kind: 'route', route: '/' });
  });
});

describe('deferred pending link', () => {
  beforeEach(() => (kv as unknown as { __clear?: () => void }).__clear?.());

  it('saves and consumes a pending route once', () => {
    savePendingLink('https://dom.app/r/AB12CD');
    expect(peekPendingLink()).toBe('/event/by-code/AB12CD');
    expect(consumePendingLink()).toBe('/event/by-code/AB12CD');
    expect(consumePendingLink()).toBeNull();
  });
});

