/**
 * Phone normalisation for emergency contacts (F1.5).
 * Reuses parsePkMobile / maskE164 from F1.2 for Pakistani numbers, and preserves foreign
 * numbers that carry an explicit international country code (+1…, +44…, +971…).
 */
import { parsePhoneNumberFromString } from 'libphonenumber-js/mobile';
import { maskE164, parsePkMobile, type PhoneParse } from '@/features/auth/phone';

export function normalizeContactPhone(input: string): PhoneParse {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, reason: 'empty' };

  // Explicit international prefix other than Pakistan (+92 / 0092)
  const cleaned = trimmed.replace(/[\s()-]/g, '');
  if (cleaned.startsWith('+') && !cleaned.startsWith('+92')) {
    const parsed = parsePhoneNumberFromString(cleaned);
    if (parsed && parsed.isValid()) {
      return { ok: true, e164: parsed.number, national: parsed.formatNational() };
    }
    return { ok: false, reason: 'format' };
  }
  if (cleaned.startsWith('00') && !cleaned.startsWith('0092')) {
    const parsed = parsePhoneNumberFromString(`+${cleaned.slice(2)}`);
    if (parsed && parsed.isValid()) {
      return { ok: true, e164: parsed.number, national: parsed.formatNational() };
    }
    return { ok: false, reason: 'format' };
  }

  return parsePkMobile(trimmed);
}

/** Mask an E.164 number for display ("+92 300 ••• ••67" or "+44 •••• ••89"). */
export function maskContactPhone(e164: string): string {
  if (e164.startsWith('+92')) return maskE164(e164);
  if (e164.length <= 5) return e164;
  return `${e164.slice(0, 3)} •••• ••${e164.slice(-2)}`;
}

