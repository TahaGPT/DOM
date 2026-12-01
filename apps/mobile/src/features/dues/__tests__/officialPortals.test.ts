import { ALLOWED_HOST_SUFFIXES, hostOf, isStale, PORTALS, REGIONS_WITHOUT_LINKS } from '../officialPortals';

describe('official portals', () => {
  it.each(PORTALS.map((p) => [p.id, p]))('%s is https and on an official government domain (.gov.pk or .gop.pk)', (_id, p) => {
    expect(p.url.startsWith('https://')).toBe(true);
    expect(ALLOWED_HOST_SUFFIXES.some((s) => hostOf(p.url).endsWith(s))).toBe(true);
  });
  it('every entry has a review date, and ids are unique', () => {
    for (const p of PORTALS) expect(Date.parse(p.reviewed)).not.toBeNaN();
    expect(new Set(PORTALS.map((p) => p.id)).size).toBe(PORTALS.length);
  });
  it('staleness: an entry older than 6 months is flagged (this is the reminder to re-check the links)', () => {
    const p = PORTALS[0]!;
    expect(isStale(p, new Date(Date.parse(p.reviewed) + 100 * 86_400_000))).toBe(false);
    expect(isStale(p, new Date(Date.parse(p.reviewed) + 200 * 86_400_000))).toBe(true);
  });
  it('no entry is older than 6 months today (fails when it is time to re-check the links)', () => {
    expect(PORTALS.filter((p) => isStale(p))).toEqual([]);
  });
  it('regions without a confirmed link are named, not guessed', () => {
    expect(REGIONS_WITHOUT_LINKS).toEqual(['sindh', 'kp', 'balochistan']);
    expect(PORTALS.every((p) => p.region === 'punjab' || p.region === 'ict')).toBe(true);
  });
  it('the web link that is not https or not on .gov.pk would be caught', () => {
    expect(ALLOWED_HOST_SUFFIXES.some((s) => hostOf('https://evil.example.com/').endsWith(s))).toBe(false);
    expect(ALLOWED_HOST_SUFFIXES.some((s) => hostOf('https://gop.pk.evil.com/').endsWith(s))).toBe(false);
  });
});
