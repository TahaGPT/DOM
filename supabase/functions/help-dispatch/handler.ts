/**
 * help-dispatch Edge Function (F3.6):
 *   - POST /help-dispatch                    create a help request for the rider's chosen Help Circle members
 *   - POST /help-dispatch?action=close       close the rider's OWN request (sorted / moving / cancelled)
 *   - POST /help-dispatch?action=twilio_callback   signature-verified SMS delivery status
 *
 * Recipients are resolved on the server from the rider's own `emergency_contacts` rows (help_circle = true,
 * not deleted). The client only sends contact ids: phone numbers and push tokens from the client are never trusted,
 * so the function cannot be used to text arbitrary numbers. (Review fix 2026-11-29.)
 *
 * Channel per member: DOM user with a push token → push · otherwise SMS when sms_enabled and a provider is
 * configured · otherwise "composer" (the app opens the phone's SMS app, labelled "SMS ready, not sent yet").
 */

export type Problem = 'puncture' | 'fuel' | 'wont_start' | 'battery' | 'lost' | 'other';
export type Channel = 'push' | 'sms' | 'composer';
export type RecipientStatus = 'sending' | 'sent' | 'delivered' | 'seen' | 'replied' | 'failed';
export type CloseStatus = 'sorted' | 'moving' | 'cancelled';

export const PROBLEMS: Problem[] = ['puncture', 'fuel', 'wont_start', 'battery', 'lost', 'other'];
export const MAX_RECIPIENTS = 5;
export const MAX_NOTE = 80;

export type CircleContact = { id: string; name: string; phoneE164: string; smsEnabled: boolean };

export type HelpDispatchBody = {
  clientId: string;
  problem: Problem;
  note?: string | null;
  lat?: number | null;
  lng?: number | null;
  /** Contact ids chosen by the rider. (Legacy clients sent `recipients[].contactId`; only the id is read.) */
  contactIds?: string[];
  recipients?: { contactId?: string }[];
};

export type RecipientResult = { contactId: string; name: string; channel: Channel; status: RecipientStatus };

export type HelpDispatchDeps = {
  userIdFor: (authorization: string) => Promise<string | null>;
  getRiderProfile: (uid: string) => Promise<{ name: string; language: 'en' | 'ur' }>;
  /** The rider's own, non-deleted Help Circle contacts among `ids`. */
  getCircleContacts: (uid: string, ids: string[]) => Promise<CircleContact[]>;
  /** Push tokens of DOM users with these phone numbers. */
  pushTokensForPhones: (phones: string[]) => Promise<Record<string, string[]>>;
  findRequest: (uid: string, clientId: string) => Promise<{ id: string } | null>;
  createRequest: (row: {
    id: string;
    rider_id: string;
    problem: Problem;
    note: string | null;
    lat: number | null;
    lng: number | null;
    client_id: string;
  }) => Promise<{ id: string }>;
  listRecipients: (requestId: string) => Promise<RecipientResult[]>;
  createRecipient: (row: {
    request_id: string;
    contact_id: string;
    name: string;
    phone_e164: string;
    channel: Channel;
    status: RecipientStatus;
  }) => Promise<{ id: string }>;
  updateRecipientStatus: (id: string, status: RecipientStatus, extra?: Record<string, unknown>) => Promise<void>;
  updateRecipientStatusBySid: (sid: string, status: RecipientStatus) => Promise<void>;
  /** Closes the request only if it belongs to uid. Returns false when it doesn't exist / isn't theirs. */
  closeRequest: (uid: string, requestId: string, status: CloseStatus, at: string) => Promise<boolean>;
  sendPush: (tokens: string[], title: string, body: string, data: Record<string, unknown>) => Promise<boolean>;
  sendSms: (to: string, body: string) => Promise<{ sid: string | null; ok: boolean }>;
  smsAvailable: boolean;
  verifyCallback: (req: Request) => Promise<Record<string, string> | null>;
  smsPrefix?: string;
  now?: () => number;
  newId?: () => string;
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const LABELS: Record<'en' | 'ur', Record<Problem, string>> = {
  en: { puncture: 'Puncture', fuel: 'Out of fuel', wont_start: "Won't start", battery: 'Battery/charge issue', lost: 'Lost', other: 'Needs help' },
  ur: { puncture: 'Puncture', fuel: 'Petrol khatam', wont_start: 'Bike start nahi ho rahi', battery: 'Battery/charge ka masla', lost: 'Rasta bhool gaye', other: 'Madad chahiye' },
};

export function problemLabel(problem: Problem, lang: 'en' | 'ur' = 'en'): string {
  return LABELS[lang][problem] ?? LABELS[lang].other;
}

export function buildHelpSms(p: { name: string; problem: Problem; note: string | null; lat: number | null; lng: number | null; lang: 'en' | 'ur'; prefix?: string }): string {
  const where = p.lat !== null && p.lng !== null ? ` https://maps.google.com/?q=${p.lat.toFixed(5)},${p.lng.toFixed(5)}` : '';
  const note = p.note ? ` "${p.note}"` : '';
  const pre = p.prefix ?? '';
  return p.lang === 'ur'
    ? `${pre}DOM: ${p.name} ruk gaye hain: ${problemLabel(p.problem, 'ur')}.${note}${where ? ` Location:${where}` : ''}`
    : `${pre}DOM: ${p.name} has stopped: ${problemLabel(p.problem, 'en')}.${note}${where ? ` Location:${where}` : ''}`;
}

function finiteOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export async function handleHelpDispatch(req: Request, deps: HelpDispatchDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  const url = new URL(req.url);
  const action = url.searchParams.get('action');

  // ── SMS delivery callback (signed by the provider) ────────────────────────
  if (action === 'twilio_callback') {
    const params = await deps.verifyCallback(req);
    if (!params) return json(403, { error: 'invalid_signature' });
    const sid = params.MessageSid ?? params.SmsSid;
    const raw = (params.MessageStatus ?? '').toLowerCase();
    const mapped: RecipientStatus | null =
      raw === 'delivered' ? 'delivered' : raw === 'failed' || raw === 'undelivered' ? 'failed' : raw === 'sent' ? 'sent' : null;
    if (sid && mapped) await deps.updateRecipientStatusBySid(sid, mapped);
    return json(200, { ok: true });
  }

  const uid = await deps.userIdFor(req.headers.get('authorization') ?? '');
  if (!uid) return json(401, { error: 'not_signed_in' });
  const nowIso = new Date(deps.now ? deps.now() : Date.now()).toISOString();

  // ── Close the rider's own request ─────────────────────────────────────────
  if (action === 'close') {
    const requestId = url.searchParams.get('requestId') ?? '';
    const status = (url.searchParams.get('status') ?? 'sorted') as CloseStatus;
    if (!UUID.test(requestId)) return json(400, { error: 'invalid_request_id' });
    if (!['sorted', 'moving', 'cancelled'].includes(status)) return json(400, { error: 'invalid_status' });
    const ok = await deps.closeRequest(uid, requestId, status, nowIso);
    return ok ? json(200, { ok: true }) : json(404, { error: 'request_not_found' });
  }

  // ── Create ────────────────────────────────────────────────────────────────
  let body: HelpDispatchBody;
  try {
    body = (await req.json()) as HelpDispatchBody;
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  if (!body || typeof body.clientId !== 'string' || !UUID.test(body.clientId)) return json(400, { error: 'invalid_client_id' });
  if (!PROBLEMS.includes(body.problem)) return json(400, { error: 'invalid_problem' });
  const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, MAX_NOTE) : null;
  const lat = finiteOrNull(body.lat);
  const lng = finiteOrNull(body.lng);
  if ((lat === null) !== (lng === null) || (lat !== null && (Math.abs(lat) > 90 || Math.abs(lng!) > 180))) {
    return json(400, { error: 'invalid_location' });
  }
  const ids = [
    ...new Set(
      (Array.isArray(body.contactIds) ? body.contactIds : (body.recipients ?? []).map((r) => r?.contactId)).filter(
        (x): x is string => typeof x === 'string' && UUID.test(x),
      ),
    ),
  ];
  if (ids.length === 0) return json(400, { error: 'no_recipients' });
  if (ids.length > MAX_RECIPIENTS) return json(400, { error: 'too_many_recipients', max: MAX_RECIPIENTS });

  const existing = await deps.findRequest(uid, body.clientId);
  if (existing) {
    return json(200, { requestId: existing.id, idempotent: true, recipients: await deps.listRecipients(existing.id) });
  }

  const contacts = await deps.getCircleContacts(uid, ids);
  if (contacts.length === 0) return json(400, { error: 'no_recipients' });

  const rider = await deps.getRiderProfile(uid);
  const reqId = deps.newId ? deps.newId() : crypto.randomUUID();
  await deps.createRequest({ id: reqId, rider_id: uid, problem: body.problem, note, lat, lng, client_id: body.clientId });

  const smsBody = buildHelpSms({ name: rider.name, problem: body.problem, note, lat, lng, lang: rider.language, prefix: deps.smsPrefix });
  const tokens = await deps.pushTokensForPhones(contacts.map((c) => c.phoneE164)).catch(() => ({}) as Record<string, string[]>);

  const results: RecipientResult[] = [];
  const composer: { name: string; phoneE164: string }[] = [];
  for (const c of contacts) {
    const pushTokens = tokens[c.phoneE164] ?? [];
    const channel: Channel = pushTokens.length > 0 ? 'push' : c.smsEnabled && deps.smsAvailable ? 'sms' : 'composer';
    const row = await deps.createRecipient({ request_id: reqId, contact_id: c.id, name: c.name, phone_e164: c.phoneE164, channel, status: 'sending' });
    let status: RecipientStatus = 'sending';
    if (channel === 'push') {
      const ok = await deps
        .sendPush(pushTokens, `${rider.name} has stopped`, problemLabel(body.problem, rider.language), { type: 'help_request', requestId: reqId, problem: body.problem })
        .catch(() => false);
      status = ok ? 'sent' : 'failed';
      await deps.updateRecipientStatus(row.id, status);
    } else if (channel === 'sms') {
      const r = await deps.sendSms(c.phoneE164, smsBody).catch(() => ({ sid: null, ok: false }));
      status = r.ok ? 'sent' : 'failed';
      await deps.updateRecipientStatus(row.id, status, r.sid ? { provider_sid: r.sid } : undefined);
    } else {
      composer.push({ name: c.name, phoneE164: c.phoneE164 });
    }
    // A failed server send still reaches the person: the app offers the phone's own SMS app for them.
    if (status === 'failed') composer.push({ name: c.name, phoneE164: c.phoneE164 });
    results.push({ contactId: c.id, name: c.name, channel, status });
  }

  return json(200, { requestId: reqId, idempotent: false, recipients: results, composerRecipients: composer, smsBody });
}
