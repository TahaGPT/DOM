import { daysLeft, expiryOf, isoDay, parseDay } from '../expiry';

const today = new Date(2026, 11, 1, 15, 30); // 1 Dec 2026, afternoon
const plus = (n: number) => isoDay(new Date(2026, 11, 1 + n));

describe('expiryOf', () => {
  it.each([
    [60, 'ok'], [31, 'ok'], [30, 'caution'], [8, 'caution'], [7, 'sos'], [1, 'sos'], [0, 'sos'], [-1, 'expired'], [-400, 'expired'],
  ])('%i days away is "%s"', (n, level) => expect(expiryOf(plus(n), today)).toEqual({ level, daysLeft: n }));
  it('no date, or an impossible one, is "none" (never a made-up status)', () => {
    expect(expiryOf(null, today).level).toBe('none');
    expect(expiryOf('', today).level).toBe('none');
    expect(expiryOf('2027-02-30', today).level).toBe('none');
    expect(expiryOf('3 March', today).level).toBe('none');
  });
  it('the time of day does not change the answer', () => {
    expect(daysLeft('2026-12-02', new Date(2026, 11, 1, 0, 1))).toBe(1);
    expect(daysLeft('2026-12-02', new Date(2026, 11, 1, 23, 59))).toBe(1);
  });
  it('crosses the end of a year', () => expect(daysLeft('2027-01-05', today)).toBe(35));
  it('parseDay rejects overflow dates', () => {
    expect(parseDay('2026-13-01')).toBeNull();
    expect(parseDay('2028-02-29')).not.toBeNull();
    expect(parseDay('2027-02-29')).toBeNull();
  });
});
