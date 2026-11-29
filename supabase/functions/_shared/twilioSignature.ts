/**
 * Twilio webhook authentication (X-Twilio-Signature): base64(HMAC-SHA1(authToken, url + sorted(key+value)…)).
 * https://www.twilio.com/docs/usage/security#validating-requests
 * Every status callback must pass this check; otherwise anyone could mark an SOS SMS "delivered".
 */
export async function twilioSignature(authToken: string, url: string, params: Record<string, string>): Promise<string> {
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join('');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(authToken), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)));
  let bin = '';
  for (const b of sig) bin += String.fromCharCode(b);
  return btoa(bin);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Reads a Twilio form callback and verifies it. Returns the params, or null when unsigned/forged/unconfigured. */
export async function verifiedTwilioForm(req: Request, authToken: string, publicUrl: string): Promise<Record<string, string> | null> {
  const sent = req.headers.get('X-Twilio-Signature') ?? '';
  if (!authToken || !sent) return null;
  const form = await req.formData().catch(() => null);
  if (!form) return null;
  const params: Record<string, string> = {};
  form.forEach((v, k) => {
    params[k] = String(v);
  });
  const expected = await twilioSignature(authToken, publicUrl, params);
  return timingSafeEqual(expected, sent) ? params : null;
}
