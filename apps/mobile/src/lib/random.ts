/**
 * Cryptographically secure randomness for ids and secret tokens.
 * React Native's JS engine (Hermes) has no global `crypto`, so `crypto.randomUUID()` crashes on a phone even though
 * it works in Jest (Node). Always use these helpers instead. (Review fix 2026-11-29.)
 */
import * as ExpoCrypto from 'expo-crypto';

function randomBytes(n: number): Uint8Array {
  try {
    const b = ExpoCrypto.getRandomBytes(n);
    if (b && b.length === n) return b;
  } catch {
    // native module unavailable (tests / web): fall through
  }
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.getRandomValues) return c.getRandomValues(new Uint8Array(n));
  throw new Error('No secure random source available');
}

/** RFC 4122 v4 UUID from a secure source. */
export function secureUuid(): string {
  const b = randomBytes(16);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Unbiased random string over `alphabet` (rejection sampling), e.g. public link tokens. */
export function secureToken(length: number, alphabet: string): string {
  const max = Math.floor(256 / alphabet.length) * alphabet.length;
  let out = '';
  while (out.length < length) {
    for (const byte of randomBytes(length * 2)) {
      if (byte < max) out += alphabet[byte % alphabet.length];
      if (out.length === length) break;
    }
  }
  return out;
}
