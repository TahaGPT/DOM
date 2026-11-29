/**
 * One SMS sender for every Edge Function (SOS, Help Circle, rescue tag, contact test).
 * Honest by construction: it never reports "delivered" itself. A message is 'sending' once a provider accepted it,
 * 'failed' otherwise; only a verified delivery callback may later mark it delivered.
 * Providers, first configured wins: Twilio · Vonage · Textbelt · generic HTTP gateway.
 * Secret names: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER (TWILIO_FROM also accepted),
 * VONAGE_API_KEY, VONAGE_API_SECRET, VONAGE_FROM, TEXTBELT_API_KEY, SMS_GATEWAY_URL, SMS_GATEWAY_KEY.
 */
export type SmsResult = { ok: boolean; sid: string | null; status: 'sending' | 'failed'; error?: string };
export type SmsSender = (to: string, body: string, opts?: { statusCallback?: string }) => Promise<SmsResult>;

type Get = (k: string) => string | undefined;
type Fetch = typeof fetch;

export function smsConfigured(get: Get): boolean {
  return Boolean(
    (get('TWILIO_ACCOUNT_SID') && get('TWILIO_AUTH_TOKEN') && (get('TWILIO_FROM_NUMBER') || get('TWILIO_FROM'))) ||
      (get('VONAGE_API_KEY') && get('VONAGE_API_SECRET')) ||
      get('TEXTBELT_API_KEY') ||
      get('SMS_GATEWAY_URL'),
  );
}

export function createSmsSender(get: Get, fetchImpl: Fetch = fetch): SmsSender {
  const fail = (error: string): SmsResult => ({ ok: false, sid: null, status: 'failed', error });
  return async (to, body, opts) => {
    try {
      const sid = get('TWILIO_ACCOUNT_SID');
      const token = get('TWILIO_AUTH_TOKEN');
      const from = get('TWILIO_FROM_NUMBER') || get('TWILIO_FROM');
      if (sid && token && from) {
        const form = new URLSearchParams({ To: to, From: from, Body: body });
        if (opts?.statusCallback) form.set('StatusCallback', opts.statusCallback);
        const res = await fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
          method: 'POST',
          headers: { Authorization: `Basic ${btoa(`${sid}:${token}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
        });
        if (!res.ok) return fail(`twilio_${res.status}`);
        const out = (await res.json()) as { sid?: string };
        return { ok: true, sid: out.sid ?? null, status: 'sending' };
      }
      const vKey = get('VONAGE_API_KEY');
      const vSecret = get('VONAGE_API_SECRET');
      if (vKey && vSecret) {
        const res = await fetchImpl('https://rest.nexmo.com/sms/json', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ api_key: vKey, api_secret: vSecret, from: get('VONAGE_FROM') || 'DOM', to: to.replace(/^\+/, ''), text: body }),
        });
        if (!res.ok) return fail(`vonage_${res.status}`);
        const out = (await res.json()) as { messages?: Array<{ status?: string; 'message-id'?: string }> };
        const msg = out.messages?.[0];
        return msg?.status === '0' ? { ok: true, sid: msg['message-id'] ?? null, status: 'sending' } : fail(`vonage_${msg?.status ?? 'unknown'}`);
      }
      const tb = get('TEXTBELT_API_KEY');
      if (tb) {
        const res = await fetchImpl('https://textbelt.com/text', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: to, message: body, key: tb }),
        });
        const out = (await res.json().catch(() => ({}))) as { success?: boolean; textId?: string | number };
        return res.ok && out.success ? { ok: true, sid: out.textId != null ? String(out.textId) : null, status: 'sending' } : fail('textbelt');
      }
      const gw = get('SMS_GATEWAY_URL');
      if (gw) {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const gwKey = get('SMS_GATEWAY_KEY');
        if (gwKey) headers.Authorization = `Bearer ${gwKey}`;
        const res = await fetchImpl(gw, { method: 'POST', headers, body: JSON.stringify({ to, message: body }) });
        return res.ok ? { ok: true, sid: null, status: 'sending' } : fail(`gateway_${res.status}`);
      }
      return fail('sms_not_configured');
    } catch (e) {
      return fail(e instanceof Error ? e.message : 'sms_error');
    }
  };
}

/** Maps a provider delivery status to ours. */
export function mapDeliveryStatus(raw: string): 'sending' | 'delivered' | 'failed' {
  const s = raw.toLowerCase();
  if (s === 'delivered') return 'delivered';
  if (s === 'failed' || s === 'undelivered' || s === 'canceled') return 'failed';
  return 'sending';
}
