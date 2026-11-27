/**
 * Pakistani mobile numbers (F1.2). Riders type numbers the way they say them ("0300 1234567"), the way they
 * see them on WhatsApp ("+92 300 1234567") or without a prefix ("3001234567"). All of them normalise to E.164
 * (+923001234567), which is what Supabase Auth stores. Uses libphonenumber-js's *mobile* metadata, so landlines
 * are rejected as well as wrong lengths (N5 error prevention).
 */
import { parsePhoneNumberFromString } from 'libphonenumber-js/mobile';

export type PhoneParse =
  | { ok: true; e164: string; national: string }
  | { ok: false; reason: 'empty' | 'format' };

/** Digits only; a leading 00 / +92 / 0 is dropped so the result is the national significant number. */
export function nationalDigits(input: string): string {
  let d = input.replace(/\D/g, '');
  if (d.startsWith('0092')) d = d.slice(4);
  else if (d.startsWith('92') && d.length > 10) d = d.slice(2);
  else if (d.startsWith('0')) d = d.slice(1);
  return d.slice(0, 10);
}

/** "3001234567" → "300 1234567" (formatted as typed, matching how numbers are written in Pakistan). */
export function formatNational(digits: string): string {
  const d = digits.replace(/\D/g, '').slice(0, 10);
  return d.length > 3 ? `${d.slice(0, 3)} ${d.slice(3)}` : d;
}

export function parsePkMobile(input: string): PhoneParse {
  const d = nationalDigits(input);
  if (!d) return { ok: false, reason: 'empty' };
  if (d.length !== 10 || !d.startsWith('3')) return { ok: false, reason: 'format' };
  const p = parsePhoneNumberFromString(d, 'PK');
  if (!p || !p.isValid()) return { ok: false, reason: 'format' };
  return { ok: true, e164: p.number, national: formatNational(d) };
}

const NBSP = '\u00A0';

/**
 * "+923001234567" → "+92 300 ••• ••67": enough to recognise your own number without showing it to onlookers.
 * Joined with no-break spaces so the number never wraps across two lines.
 */
export function maskE164(e164: string): string {
  const d = e164.replace(/\D/g, '');
  if (!d.startsWith('92') || d.length !== 12) return e164;
  return ['+92', d.slice(2, 5), '•••', `••${d.slice(-2)}`].join(NBSP);
}
