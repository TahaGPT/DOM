/**
 * contact-test-sms (F1.5): sends a rate-limited (3/day/user) test SMS to an emergency contact via Twilio,
 * and handles Twilio delivery status callbacks.
 * Pure request handler with injected dependencies so it is unit-tested without a database or Twilio network call.
 */
export const DAILY_TEST_SMS_LIMIT = 3;

export type ContactRow = {
  id: string;
  name: string;
  phoneE164: string;
};

export type SendSmsResult = {
  sid: string;
  status: 'sending' | 'delivered' | 'failed';
};

export type Deps = {
  userIdFor: (authorization: string) => Promise<string | null>;
  countTodayMessages: (uid: string) => Promise<number>;
  getContact: (uid: string, contactId: string) => Promise<ContactRow | null>;
  getRiderName: (uid: string) => Promise<string>;
  sendTwilioSms: (toE164: string, body: string) => Promise<SendSmsResult>;
  recordTestMessage: (entry: {
    userId: string;
    contactId: string;
    toE164: string;
    body: string;
    providerSid: string;
    status: 'sending' | 'delivered' | 'failed';
  }) => Promise<string>;
  updateMessageStatus?: (providerSid: string, status: 'sending' | 'delivered' | 'failed') => Promise<void>;
  /** Verifies the provider webhook signature; returns its params or null (forged/unsigned). */
  verifyCallback?: (req: Request) => Promise<Record<string, string> | null>;
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export function buildTestSmsBody(riderName: string): string {
  const safeName = riderName.trim() || 'Your rider';
  return `DOM ALERT (Test): ${safeName} is testing their emergency contact alert. If an emergency happens on a ride, DOM will SMS you their live location link and emergency number.`;
}

function mapTwilioStatus(raw: string): 'sending' | 'delivered' | 'failed' {
  const s = raw.toLowerCase();
  if (s === 'delivered') return 'delivered';
  if (s === 'failed' || s === 'undelivered' || s === 'canceled') return 'failed';
  return 'sending';
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const url = new URL(req.url);
  if (url.searchParams.get('callback') === '1' && deps.updateMessageStatus) {
    const params = deps.verifyCallback ? await deps.verifyCallback(req) : null;
    if (!params) return json(403, { error: 'invalid_signature' });
    const sid = params.MessageSid;
    const status = params.MessageStatus;
    if (!sid || !status) return json(400, { error: 'invalid_callback' });
    await deps.updateMessageStatus(sid, mapTwilioStatus(status));
    return json(200, { updated: true });
  }

  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json(401, { error: 'not_signed_in' });
  const uid = await deps.userIdFor(authorization);
  if (!uid) return json(401, { error: 'not_signed_in' });

  let payload: { contactId?: string } = {};
  try {
    payload = (await req.json()) as { contactId?: string };
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  if (!payload.contactId) return json(400, { error: 'missing_contact_id' });

  const sentToday = await deps.countTodayMessages(uid);
  if (sentToday >= DAILY_TEST_SMS_LIMIT) {
    return json(429, { error: 'rate_limit_exceeded', limit: DAILY_TEST_SMS_LIMIT });
  }

  const contact = await deps.getContact(uid, payload.contactId);
  if (!contact) return json(404, { error: 'contact_not_found' });

  const riderName = await deps.getRiderName(uid);
  const body = buildTestSmsBody(riderName);

  try {
    const sent = await deps.sendTwilioSms(contact.phoneE164, body);
    const messageId = await deps.recordTestMessage({
      userId: uid,
      contactId: contact.id,
      toE164: contact.phoneE164,
      body,
      providerSid: sent.sid,
      status: sent.status,
    });
    return json(200, { messageId, sid: sent.sid, status: sent.status, preview: body });
  } catch (e) {
    console.error('contact-test-sms failed', uid, e instanceof Error ? e.message : e);
    return json(502, { error: 'sms_delivery_failed' });
  }
}

