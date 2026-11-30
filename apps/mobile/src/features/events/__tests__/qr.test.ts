import { checkScan, parseCheckinQr } from '../qr';

// Freshness and authenticity are checked by the server (supabase/tests/0023_check_in.sql); the app only routes a scan.
const EV = 'ce000000-0000-4000-8000-000000000001';
const code = `DOMCHK:${EV}:29000000:0123456789abcdef`;

it('reads the ride and minute from a DOM check-in code', () => {
  expect(parseCheckinQr(` ${code} `)).toEqual({ eventId: EV, minute: 29000000 });
});

it('refuses other QR codes and codes for another ride before calling the server', () => {
  expect(checkScan('https://example.com', EV)).toBe('notDom');
  expect(checkScan(`DOMCHK:${EV}:abc:0123456789abcdef`, EV)).toBe('notDom');
  expect(checkScan(code, 'ce000000-0000-4000-8000-000000000002')).toBe('otherRide');
  expect(checkScan(code, EV.toUpperCase())).toBe('send');
});
