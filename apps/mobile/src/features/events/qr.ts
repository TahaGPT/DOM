/**
 * Check-in QR payload (F4.3): `DOMCHK:<eventId>:<minute>:<code>`. The app only reads which ride it belongs to; whether
 * the code is genuine and fresh is decided by the server (`check_in`), which keeps the secret.
 */
const PATTERN = /^DOMCHK:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):(\d{1,12}):([0-9a-f]{16})$/i;

export function parseCheckinQr(text: string): { eventId: string; minute: number } | null {
  const m = PATTERN.exec(text.trim());
  return m ? { eventId: m[1]!.toLowerCase(), minute: Number(m[2]) } : null;
}

/** What to do with a scanned code on this ride's lobby, before calling the server. */
export function checkScan(text: string, eventId: string): 'send' | 'notDom' | 'otherRide' {
  const p = parseCheckinQr(text);
  if (!p) return 'notDom';
  return p.eventId === eventId.toLowerCase() ? 'send' : 'otherRide';
}
