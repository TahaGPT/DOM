import { formatNational, maskE164, nationalDigits, parsePkMobile } from '../phone';

describe('parsePkMobile', () => {
  it.each(['0300 1234567', '+923001234567', '3001234567', '+92 300 1234567', '0092 300-1234567', '0321-7654321'])('accepts %s', (input) => {
    const r = parsePkMobile(input);
    expect(r.ok).toBe(true);
  });

  it('normalises every common way of writing the same number to E.164', () => {
    for (const input of ['0300 1234567', '+923001234567', '3001234567']) {
      expect(parsePkMobile(input)).toEqual({ ok: true, e164: '+923001234567', national: '300 1234567' });
    }
  });

  it('rejects short numbers, empty input and landlines', () => {
    expect(parsePkMobile('12345')).toEqual({ ok: false, reason: 'format' });
    expect(parsePkMobile('')).toEqual({ ok: false, reason: 'empty' });
    expect(parsePkMobile('051 1234567')).toEqual({ ok: false, reason: 'format' }); // Islamabad landline
    expect(parsePkMobile('042 35761234')).toEqual({ ok: false, reason: 'format' }); // Lahore landline
  });
});

it('formats as typed and caps at 10 digits', () => {
  expect(formatNational('300')).toBe('300');
  expect(formatNational('3001')).toBe('300 1');
  expect(formatNational('300123456789')).toBe('300 1234567');
  expect(nationalDigits('+92 300 1234567')).toBe('3001234567');
});

it('masks the middle of the number for display', () => {
  expect(maskE164('+923001234567')).toBe('+92\u00A0300\u00A0•••\u00A0••67');
});
