import { clock12, openStatus, parseHours } from '../openNow';

// Pakistan is UTC+5 all year. These are PK wall-clock times written as UTC-5h.
const pk = (iso: string) => new Date(new Date(`${iso}:00Z`).getTime() - 5 * 3600_000); // 2026-12-02 is a Wednesday

describe('openStatus', () => {
  it('24/7 is open with no closing time', () => {
    expect(openStatus('24/7', pk('2026-12-02T03:00'))).toEqual({ state: 'open', closesAt: null });
  });
  it('inside a daily range: open, says when it closes', () => {
    expect(openStatus('Mo-Sa 09:00-19:00', pk('2026-12-02T10:30'))).toEqual({ state: 'open', closesAt: '7 pm' });
  });
  it('before opening: closed, says when it opens', () => {
    expect(openStatus('Mo-Sa 09:00-19:00', pk('2026-12-02T07:00'))).toEqual({ state: 'closed', opensAt: '9 am' });
  });
  it('after closing on Saturday: opens Monday', () => {
    expect(openStatus('Mo-Sa 09:00-19:00', pk('2026-12-05T20:00'))).toEqual({ state: 'closed', opensAt: 'Mo 9 am' }); // Saturday night
  });
  it('overnight range 22:00-02:00: open at 23:00 and at 01:00 next day, closed at 03:00', () => {
    expect(openStatus('22:00-02:00', pk('2026-12-02T23:00'))).toEqual({ state: 'open', closesAt: '2 am' });
    expect(openStatus('22:00-02:00', pk('2026-12-03T01:00'))).toEqual({ state: 'open', closesAt: '2 am' });
    expect(openStatus('22:00-02:00', pk('2026-12-03T03:00')).state).toBe('closed');
  });
  it('an overnight range on Sunday runs into Monday', () => {
    expect(openStatus('Su 22:00-02:00', pk('2026-12-07T01:00')).state).toBe('open'); // Monday 01:00
  });
  it('split day: closed in the afternoon break', () => {
    const h = 'Mo-Fr 08:00-12:00,14:00-18:00';
    expect(openStatus(h, pk('2026-12-02T13:00'))).toEqual({ state: 'closed', opensAt: '2 pm' });
    expect(openStatus(h, pk('2026-12-02T15:00'))).toEqual({ state: 'open', closesAt: '6 pm' });
  });
  it('Friday prayer break: a later rule replaces Friday', () => {
    const h = 'Mo-Su 09:00-21:00; Fr 09:00-12:00,14:30-21:00';
    expect(openStatus(h, pk('2026-12-04T13:00')).state).toBe('closed');
    expect(openStatus(h, pk('2026-12-04T15:00')).state).toBe('open');
    expect(openStatus(h, pk('2026-12-03T13:00')).state).toBe('open');
  });
  it('"Su off" closes Sundays', () => {
    expect(openStatus('Mo-Su 09:00-21:00; Su off', pk('2026-12-06T12:00')).state).toBe('closed');
  });
  it('adjacent ranges extend the opening time', () => {
    expect(openStatus('Mo-Su 08:00-12:00,12:00-20:00', pk('2026-12-02T10:00'))).toEqual({ state: 'open', closesAt: '8 pm' });
  });
  it('anything it cannot read is unknown, never a guess', () => {
    for (const h of ['sunrise-sunset', 'by appointment', 'Mo-Fr 9am-5pm', '', null, undefined, 'Mo-Fr 25:00-26:00']) {
      expect(openStatus(h as string | null, pk('2026-12-02T10:00'))).toEqual({ state: 'unknown' });
    }
  });
  it('parseHours returns null for unreadable text', () => expect(parseHours('PH off')).toBeNull());
  it('formats 12-hour clock', () => {
    expect([clock12(0), clock12(9 * 60), clock12(12 * 60), clock12(13 * 60 + 30), clock12(23 * 60 + 59)]).toEqual(['12 am', '9 am', '12 pm', '1:30 pm', '11:59 pm']);
  });
});
