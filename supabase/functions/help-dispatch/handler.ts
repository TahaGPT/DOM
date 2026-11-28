/**
 * help-dispatch Edge Function (F3.6):
 *   - POST /help-dispatch: Creates a help_request + recipient rows, sends push/SMS.
 *     Idempotent on client UUID (body.clientId).
 *   - POST /help-dispatch?action=close&requestId=...: Closes a request (sorted/moving/cancelled).
 *   - POST /help-dispatch?action=twilio_callback: Twilio delivery status webhook.
 *
 * Channel selection:
 *   - Contacts who are DOM app users → push
 *   - Others with smsEnabled → sms (Twilio)
 *   - No data / smsEnabled=false → composer (returned to client for native SMS)
 */

export type Problem = 'puncture' | 'fuel' | 'wont_start' | 'battery' | 'lost' | 'other';
export type Channel = 'push' | 'sms' | 'composer';
export type RecipientStatus = 'sending' | 'sent' | 'delivered' | 'seen' | 'replied' | 'failed';
export type CloseStatus = 'sorted' | 'moving' | 'cancelled';

export type HelpRecipientInput = {
  contactId: string;
  name: string;
  phoneE164: string | null;
  smsEnabled: boolean;
  pushToken: string | null;
};

export type HelpDispatchBody = {
  clientId: string;
  problem: Problem;
  note?: string | null;
  lat?: number | null;
  lng?: number | null;
  recipients: HelpRecipientInput[];
};

export type HelpDispatchDeps = {
  now?: () => number;
  userIdFor: (authorization: string) => Promise<string | null>;
  getRiderProfile: (uid: string) => Promise<{ name: string; phone: string; language: 'en' | 'ur' }>;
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
  createRecipient: (row: {
    request_id: string;
    contact_id: string | null;
    name: string;
    phone_e164: string | null;
    channel: Channel;
    status: RecipientStatus;
  }) => Promise<{ id: string }>;
  updateRecipientStatus: (id: string, status: RecipientStatus, extra?: Record<string, unknown>) => Promise<void>;
  updateRequestStatus: (requestId: string, status: CloseStatus) => Promise<void>;
  sendPush: (token: string, title: string, body: string, data: Record<string, unknown>) => Promise<boolean>;
  sendSms: (to: string, body: string) => Promise<{ sid: string | null; ok: boolean }>;
  liveBaseUrl: string;
};

function problemLabel(problem: Problem): string {
  const labels: Record<Problem, string> = {
    puncture: 'Puncture',
    fuel: 'Out of fuel',
    wont_start: "Won't start",
    battery: 'Battery/charge issue',
    lost: 'Lost',
    other: 'Needs help',
  };
  return labels[problem] ?? 'Needs help';
}

export async function handleHelpDispatch(
  req: Request,
  deps: HelpDispatchDeps,
): Promise<Response> {
  const url = new URL(req.url);
  const action = url.searchParams.get('action');

  // ── Twilio delivery callback ──────────────────────────────────────────────
  if (action === 'twilio_callback') {
    const form = await req.formData();
    const sid = form.get('SmsSid') as string | null;
    const statusRaw = (form.get('MessageStatus') as string | null) ?? '';
    if (!sid) return new Response('ok', { status: 200 });
    // Map Twilio statuses to our ladder (monotonic: only advance)
    const statusMap: Record<string, RecipientStatus> = {
      queued: 'sending',
      sent: 'sent',
      delivered: 'delivered',
      undelivered: 'failed',
      failed: 'failed',
    };
    const mapped = statusMap[statusRaw];
    if (mapped) {
      // The sid is stored as provider_sid on a future field — for now no-op
      // (requires finding the recipient by provider_sid, out of scope for handler test)
    }
    return new Response('ok', { status: 200 });
  }

  // ── Close a request ───────────────────────────────────────────────────────
  if (action === 'close') {
    const auth = req.headers.get('authorization') ?? '';
    const uid = await deps.userIdFor(auth);
    if (!uid) return new Response('Unauthorized', { status: 401 });

    const requestId = url.searchParams.get('requestId');
    const statusParam = (url.searchParams.get('status') ?? 'sorted') as CloseStatus;
    if (!requestId) return new Response('requestId required', { status: 400 });
    if (!['sorted', 'moving', 'cancelled'].includes(statusParam)) {
      return new Response('invalid status', { status: 400 });
    }
    await deps.updateRequestStatus(requestId, statusParam);
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }

  // ── Create a new help request ─────────────────────────────────────────────
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const auth = req.headers.get('authorization') ?? '';
  const uid = await deps.userIdFor(auth);
  if (!uid) return new Response('Unauthorized', { status: 401 });

  let body: HelpDispatchBody;
  try {
    body = (await req.json()) as HelpDispatchBody;
  } catch {
    return new Response('Bad JSON', { status: 400 });
  }

  if (!body.clientId || !body.problem || !Array.isArray(body.recipients)) {
    return new Response('clientId, problem and recipients required', { status: 400 });
  }
  if (!['puncture','fuel','wont_start','battery','lost','other'].includes(body.problem)) {
    return new Response('invalid problem', { status: 400 });
  }

  // Idempotency check
  const existing = await deps.findRequest(uid, body.clientId);
  if (existing) {
    return new Response(JSON.stringify({ requestId: existing.id, idempotent: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }

  const riderProfile = await deps.getRiderProfile(uid);
  const reqId = crypto.randomUUID();

  await deps.createRequest({
    id: reqId,
    rider_id: uid,
    problem: body.problem,
    note: body.note ?? null,
    lat: body.lat ?? null,
    lng: body.lng ?? null,
    client_id: body.clientId,
  });

  const problemText = problemLabel(body.problem);
  const mapLink = body.lat != null && body.lng != null
    ? `https://maps.google.com/?q=${body.lat},${body.lng}`
    : null;
  const smsBody = `${riderProfile.name} has stopped: ${problemText}.${mapLink ? ' Location: ' + mapLink : ''}`;

  const composerRecipients: HelpRecipientInput[] = [];

  for (const recipient of body.recipients) {
    let channel: Channel;
    let status: RecipientStatus;

    if (recipient.pushToken) {
      channel = 'push';
      status = 'sending';
    } else if (recipient.smsEnabled && recipient.phoneE164) {
      channel = 'sms';
      status = 'sending';
    } else {
      channel = 'composer';
      status = 'sending';
      composerRecipients.push(recipient);
    }

    const row = await deps.createRecipient({
      request_id: reqId,
      contact_id: recipient.contactId || null,
      name: recipient.name,
      phone_e164: recipient.phoneE164 ?? null,
      channel,
      status,
    });

    if (channel === 'push' && recipient.pushToken) {
      const pushOk = await deps.sendPush(
        recipient.pushToken,
        `${riderProfile.name} has stopped`,
        problemText,
        { type: 'help_request', requestId: reqId, problem: body.problem },
      );
      await deps.updateRecipientStatus(row.id, pushOk ? 'sent' : 'failed');
    } else if (channel === 'sms' && recipient.phoneE164) {
      const smsResult = await deps.sendSms(recipient.phoneE164, smsBody);
      await deps.updateRecipientStatus(row.id, smsResult.ok ? 'sent' : 'failed');
    }
  }

  return new Response(
    JSON.stringify({
      requestId: reqId,
      composerRecipients: composerRecipients.map((r) => ({
        name: r.name,
        phoneE164: r.phoneE164,
      })),
      smsBody,
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

