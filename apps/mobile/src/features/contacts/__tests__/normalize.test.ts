/**
 * Phone normalisation unit tests (F1.5).
 */
import { maskContactPhone, normalizeContactPhone } from '../normalize';

describe('normalizeContactPhone', () => {
  it('normalises Pakistani mobile formats to E.164', () => {
    expect(normalizeContactPhone('0300-1112233')).toEqual({
      ok: true,
      e164: '+923001112233',
      national: '300 1112233',
    });
    expect(normalizeContactPhone('+92 300 1112233')).toEqual({
      ok: true,
      e164: '+923001112233',
      national: '300 1112233',
    });
    expect(normalizeContactPhone('3001112233')).toEqual({
      ok: true,
      e164: '+923001112233',
      national: '300 1112233',
    });
  });

  it('keeps foreign numbers with their country code', () => {
    const uk = normalizeContactPhone('+44 7911 123456');
    expect(uk.ok).toBe(true);
    if (uk.ok) expect(uk.e164).toBe('+447911123456');

    const us = normalizeContactPhone('001 415 555 2671');
    expect(us.ok).toBe(true);
    if (us.ok) expect(us.e164).toBe('+14155552671');
  });

  it('rejects empty and invalid numbers', () => {
    expect(normalizeContactPhone('')).toEqual({ ok: false, reason: 'empty' });
    expect(normalizeContactPhone('12345')).toEqual({ ok: false, reason: 'format' });
    expect(normalizeContactPhone('+44 12')).toEqual({ ok: false, reason: 'format' });
  });
});

describe('maskContactPhone', () => {
  it('masks Pakistani numbers with dots', () => {
    const masked = maskContactPhone('+923001112233');
    expect(masked).toContain('+92');
    expect(masked).toContain('••33');
  });

  it('masks foreign numbers', () => {
    expect(maskContactPhone('+447911123456')).toBe('+44 •••• ••56');
  });
});

