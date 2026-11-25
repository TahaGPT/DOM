import { redact, REDACTED, sanitizeProps, scrubEvent } from '../privacy';

describe('telemetry privacy filters', () => {
  it('drops location, contact and token keys at any depth', () => {
    const out = redact({ lat: 33.7, lng: 73.1, nested: { coords: [1, 2], phone: '0300', ok: 'yes', deeper: { email: 'a@b.co' } }, polyline: 'abc' });
    expect(out).toEqual({ nested: { ok: 'yes', deeper: {} } });
  });

  it('masks coordinates, phone numbers and emails hidden inside ordinary strings', () => {
    expect(redact('crash near 33.6844, 73.0479 call +92 300 1234567 or ali@example.com')).toBe(
      `crash near ${REDACTED} call ${REDACTED} or ${REDACTED}`,
    );
  });

  it('scrubEvent keeps only an opaque user id and strips request data', () => {
    const e = scrubEvent({
      user: { id: 'u1', email: 'ali@example.com', ip_address: '1.2.3.4' },
      request: { url: 'x' },
      extra: { location: { lat: 1 }, screen: 'ridemode' },
      message: 'failed at 33.6844, 73.0479',
      breadcrumbs: [{ message: 'sms to +923001234567', data: { phone: '+92', step: 2 } }],
      exception: { values: [{ value: 'bad email ali@example.com' }] },
    });
    expect(e.user).toEqual({ id: 'u1' });
    expect(e.request).toBeUndefined();
    expect(e.extra).toEqual({ screen: 'ridemode' });
    expect(e.message).toBe(`failed at ${REDACTED}`);
    expect(e.breadcrumbs?.[0]).toEqual({ message: `sms to ${REDACTED}`, data: { step: 2 } });
    expect(e.exception?.values?.[0]?.value).toBe(`bad email ${REDACTED}`);
  });

  it('sanitizeProps keeps primitives only and never location', () => {
    expect(sanitizeProps({ screen: 'home', count: 3, ok: true, lat: 33.7, location: 'x', obj: { a: 1 }, fn: () => 1 })).toEqual({
      screen: 'home', count: 3, ok: true,
    });
  });
});
