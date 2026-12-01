/**
 * sos-dispatch Edge Function (F3.2):
 *   - Idempotent on `incident_id` (retries within 30 s never double-send SMS or push)
 *   - Upserts `incidents`, creates 2-hour `live_tracks` token
 *   - Sends critical Expo push to active convoy members (if `event_id` is set)
 *   - Sends localized (en/ur) Twilio SMS to contacts with `smsEnabled = true`
 *   - Handles `?action=resolve` ("I'm safe") follow-up messages + token stop
 *   - Handles `?callback=1` Twilio delivery status webhooks (signature-verified; unsigned callbacks are rejected)
 *
 * Review fixes (2026-11-29):
 *   - The incident is CLAIMED atomically and only by its owner (`claimIncident`): another user's incident id can never be
 *     overwritten, and two overlapping retries can never both send SMS.
 *   - SMS never say "delivered" unless a verified provider callback says so (see _shared/sms.ts).
 *   - Non-prod backends prefix "[TEST]" and never tell a contact to call 1122 (_shared/env.ts).
 *   - Times are Pakistan time; the live link comes from LIVE_BASE_URL (Google Maps link when it is not set).
 */

export type IncidentType = 'crash' | 'manual';
export type IncidentStatus = 'countdown' | 'dispatching' | 'dispatched' | 'resolved' | 'cancelled';
export type ActionKind =
  | 'push_group'
  | 'sms'
  | 'sms_native'
  | 'call'
  | 'live_track'
  | 'followup_sms'
  | 'followup_push';
export type ActionStatus = 'sending' | 'delivered' | 'failed' | 'composer_opened' | 'active' | 'stopped';

export type DispatchContact = {
  id: string;
  name: string;
  phoneE164: string;
  relationship: string | null;
  smsEnabled: boolean;
};

export type RiderProfile = {
  name: string;
  phone: string;
  language: 'en' | 'ur';
};

export type IncidentRecord = {
  id: string;
  userId: string;
  type: IncidentType;
  status: IncidentStatus;
  eventId: string | null;
  lat: number | null;
  lng: number | null;
  place: string | null;
  dispatchedAt: string | null;
  resolvedAt: string | null;
};

export type IncidentActionRecord = {
  id: string;
  incidentId: string;
  kind: ActionKind;
  targetLabel: string;
  targetContactId?: string | null;
  providerSid?: string | null;
  status: ActionStatus;
  detail?: string | null;
  createdAt: string;
};

export type ClaimResult = 'claimed' | 'busy' | 'done' | 'forbidden';

export type SosDispatchDeps = {
  now?: () => number;
  generateToken?: () => string;
  /** Public origin of apps/live; null → SMS carry a Google Maps link instead of a live page. */
  liveBaseUrl?: string | null;
  /** Number contacts are told to call; null (every TEST backend without a test number) → sentence left out. */
  emergencyNumber?: string | null;
  /** "[TEST] " on non-prod backends. */
  smsPrefix?: string;
  /** IANA zone for times in SMS. Defaults to Asia/Karachi. */
  timeZone?: string;
  /** Twilio StatusCallback URL for SMS sent by this function (omit to skip delivery callbacks). */
  statusCallbackUrl?: string | null;
  /** Verifies a provider webhook and returns its params, or null when it is unsigned/forged. */
  verifyCallback: (req: Request) => Promise<Record<string, string> | null>;
  userIdFor: (authorization: string) => Promise<string | null>;
  getRiderProfile: (uid: string) => Promise<RiderProfile>;
  getIncident: (uid: string, incidentId: string) => Promise<IncidentRecord | null>;
  /**
   * Atomically creates the incident (or takes over the owner's own countdown/cancelled row) in status 'dispatching'.
   * 'forbidden' = the id belongs to someone else · 'done' = already dispatched/resolved · 'busy' = another request is
   * dispatching it right now (less than 60 s ago).
   */
  claimIncident: (row: {
    id: string;
    userId: string;
    type: IncidentType;
    eventId: string | null;
    lat: number | null;
    lng: number | null;
    place: string | null;
    at: string;
  }) => Promise<ClaimResult>;
  /** Marks the claimed incident dispatched and returns it. */
  finishIncident: (uid: string, incidentId: string, dispatchedAt: string) => Promise<IncidentRecord>;
  resolveIncident: (uid: string, incidentId: string, resolvedAt: string) => Promise<IncidentRecord | null>;
  createLiveTrack: (row: {
    incidentId: string;
    userId: string;
    token: string;
    eventId: string | null;
    expiresAt: string;
    lat: number | null;
    lng: number | null;
  }) => Promise<{ token: string; expiresAt: string }>;
  getLiveTrackByIncident: (incidentId: string) => Promise<{ token: string; expiresAt: string } | null>;
  stopLiveTrack: (incidentId: string, stoppedAt: string) => Promise<void>;
  getEnabledContacts: (uid: string) => Promise<DispatchContact[]>;
  getConvoyPushTokens: (eventId: string, excludeUid: string) => Promise<string[]>;
  sendExpoPush: (
    tokens: string[],
    payload: { title: string; body: string; channelId: string; data: Record<string, unknown> },
  ) => Promise<{ okCount: number }>;
  sendSms: (toE164: string, body: string) => Promise<{ sid: string | null; status: 'sending' | 'failed' }>;
  insertAction: (row: {
    incidentId: string;
    userId: string;
    kind: ActionKind;
    targetLabel: string;
    targetContactId?: string | null;
    providerSid?: string | null;
    status: ActionStatus;
    detail?: string | null;
  }) => Promise<IncidentActionRecord>;
  listActions: (incidentId: string) => Promise<IncidentActionRecord[]>;
  updateActionBySid: (providerSid: string, status: ActionStatus) => Promise<void>;
};

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });

function mapTwilioStatus(raw: string): ActionStatus {
  const s = raw.toLowerCase();
  if (s === 'delivered') return 'delivered';
  if (s === 'failed' || s === 'undelivered' || s === 'canceled') return 'failed';
  return 'sending';
}

export function buildAlertSmsBody(params: {
  language: 'en' | 'ur';
  name: string;
  place: string;
  link: string;
  phone: string;
  emergencyNumber: string | null;
  prefix?: string;
}): string {
  const safeName = params.name.trim() || 'Rider';
  const safePlace = params.place.trim() || 'their route';
  // riders who signed in with email or Google may have no number: ask people to call, without a blank number
  const phone = params.phone.trim();
  const reach = phone ? `Call ${safeName}: ${phone}.` : `Call ${safeName} now.`;
  const pre = params.prefix ?? '';
  if (params.language === 'ur') {
    const call = params.emergencyNumber ? ` Rabta na ho to ${params.emergencyNumber} par call karein.` : '';
    return `${pre}DOM ALERT: ${safeName} ka ${safePlace} ke qareeb hadsa ho sakta hai. Location: ${params.link} . ${reach}${call}`;
  }
  const call = params.emergencyNumber ? ` If you can't reach them, call ${params.emergencyNumber}.` : '';
  return `${pre}DOM ALERT: ${safeName} may have crashed near ${safePlace}. Location: ${params.link} . ${reach}${call}`;
}

export function buildSafeFollowupSmsBody(params: {
  language: 'en' | 'ur';
  name: string;
  timeLabel: string;
  prefix?: string;
}): string {
  const safeName = params.name.trim() || 'Rider';
  const pre = params.prefix ?? '';
  if (params.language === 'ur') {
    return `${pre}DOM UPDATE: ${safeName} ne ${params.timeLabel} par khud ko mehfooz (I'm safe) mark kar diya hai. Sab theek hai.`;
  }
  return `${pre}DOM UPDATE: ${safeName} marked themselves safe at ${params.timeLabel}. False alarm / all OK now.`;
}

/** Where an SMS points: the live page when it is deployed, otherwise a plain map pin (still useful, never a dead link). */
export function alertLink(liveBaseUrl: string | null | undefined, token: string, lat: number | null, lng: number | null): string {
  if (liveBaseUrl) return `${liveBaseUrl.replace(/\/+$/, '')}/?t=${encodeURIComponent(token)}`;
  if (lat !== null && lng !== null) return `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}`;
  return '(location unavailable)';
}

export function riderDownRoute(p: { incidentId: string; riderName: string; riderPhone: string; lat: number | null; lng: number | null; token: string }): string {
  const q = new URLSearchParams({ riderName: p.riderName, riderPhone: p.riderPhone, token: p.token });
  if (p.lat !== null && p.lng !== null) {
    q.set('lat', String(p.lat));
    q.set('lng', String(p.lng));
  }
  return `/sos/rider-down/${encodeURIComponent(p.incidentId)}?${q.toString()}`;
}

function defaultToken(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function formatTimeHHMM(ms: number, timeZone = 'Asia/Karachi'): string {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(new Date(ms));
}

export async function handle(req: Request, deps: SosDispatchDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const url = new URL(req.url);

  // 1. Twilio delivery status webhook
  if (url.searchParams.get('callback') === '1') {
    const params = await deps.verifyCallback(req);
    if (!params) return json(403, { error: 'invalid_signature' });
    const sid = params.MessageSid;
    const status = params.MessageStatus;
    if (!sid || !status) return json(400, { error: 'invalid_callback' });
    await deps.updateActionBySid(sid, mapTwilioStatus(status));
    return json(200, { updated: true });
  }

  // Auth required for dispatch & resolve
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json(401, { error: 'not_signed_in' });
  const uid = await deps.userIdFor(authorization);
  if (!uid) return json(401, { error: 'not_signed_in' });

  const nowMs = deps.now ? deps.now() : Date.now();
  const nowIso = new Date(nowMs).toISOString();

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return json(400, { error: 'invalid_json' });
  }

  // 2. Resolve ("I'm safe")
  if (url.searchParams.get('action') === 'resolve') {
    const incidentId = typeof body.incident_id === 'string' ? body.incident_id : '';
    if (!incidentId) return json(400, { error: 'missing_incident_id' });

    const resolved = await deps.resolveIncident(uid, incidentId, nowIso);
    if (!resolved) return json(404, { error: 'incident_not_found' });

    await deps.stopLiveTrack(incidentId, nowIso);
    const rider = await deps.getRiderProfile(uid);
    const timeLabel = formatTimeHHMM(nowMs, deps.timeZone);
    const followupText = buildSafeFollowupSmsBody({
      language: rider.language,
      name: rider.name,
      timeLabel,
      prefix: deps.smsPrefix,
    });

    const contacts = (await deps.getEnabledContacts(uid)).filter((c) => c.smsEnabled);
    for (const c of contacts) {
      try {
        const sent = await deps.sendSms(c.phoneE164, followupText);
        await deps.insertAction({
          incidentId,
          userId: uid,
          kind: 'followup_sms',
          targetLabel: c.name,
          targetContactId: c.id,
          providerSid: sent.sid,
          status: sent.status,
        });
      } catch {
        await deps.insertAction({
          incidentId,
          userId: uid,
          kind: 'followup_sms',
          targetLabel: c.name,
          targetContactId: c.id,
          status: 'failed',
        });
      }
    }

    if (resolved.eventId) {
      const tokens = await deps.getConvoyPushTokens(resolved.eventId, uid);
      if (tokens.length > 0) {
        const pushRes = await deps
          .sendExpoPush(tokens, {
            title: `${rider.name} is safe`,
            body: followupText,
            channelId: 'ride_alerts',
            data: { incidentId, type: 'sos_resolved', route: `/sos/status/${incidentId}` },
          })
          .catch(() => ({ okCount: 0 }));
        await deps.insertAction({
          incidentId,
          userId: uid,
          kind: 'followup_push',
          targetLabel: `Group riders (${pushRes.okCount}/${tokens.length})`,
          status: pushRes.okCount > 0 ? 'delivered' : 'failed',
        });
      }
    }

    const actions = await deps.listActions(incidentId);
    return json(200, { incident: resolved, actions });
  }

  // 3. Dispatch SOS (idempotent on incident_id)
  const incidentId = typeof body.incident_id === 'string' ? body.incident_id : '';
  const type: IncidentType = body.type === 'manual' ? 'manual' : 'crash';
  const eventId = typeof body.event_id === 'string' && body.event_id ? body.event_id : null;
  const loc = (body.location ?? {}) as { lat?: unknown; lng?: unknown; place?: unknown };
  const lat = typeof loc.lat === 'number' && Number.isFinite(loc.lat) ? loc.lat : null;
  const lng = typeof loc.lng === 'number' && Number.isFinite(loc.lng) ? loc.lng : null;
  const place = typeof loc.place === 'string' ? loc.place : null;

  if (!incidentId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(incidentId)) {
    return json(400, { error: 'missing_incident_id' });
  }
  if ((lat === null) !== (lng === null) || (lat !== null && (Math.abs(lat) > 90 || Math.abs(lng!) > 180))) {
    return json(400, { error: 'invalid_location' });
  }

  const claim = await deps.claimIncident({ id: incidentId, userId: uid, type, eventId, lat, lng, place, at: nowIso });
  if (claim === 'forbidden') return json(404, { error: 'incident_not_found' });
  if (claim === 'busy') return json(409, { error: 'dispatch_in_progress', retryable: true });
  if (claim === 'done') {
    const existing = await deps.getIncident(uid, incidentId);
    const existingTrack = await deps.getLiveTrackByIncident(incidentId);
    const existingActions = await deps.listActions(incidentId);
    return json(200, {
      idempotent: true,
      incident: existing,
      liveTrackToken: existingTrack?.token ?? null,
      actions: existingActions,
    });
  }

  const token = (deps.generateToken ?? defaultToken)();
  const expiresAt = new Date(nowMs + TWO_HOURS_MS).toISOString();
  const track = await deps.createLiveTrack({
    incidentId,
    userId: uid,
    token,
    eventId,
    expiresAt,
    lat,
    lng,
  });

  await deps.insertAction({
    incidentId,
    userId: uid,
    kind: 'live_track',
    targetLabel: 'Live location sharing',
    status: 'active',
    detail: track.token,
  });

  const rider = await deps.getRiderProfile(uid);
  const liveLink = alertLink(deps.liveBaseUrl, track.token, lat, lng);
  const placeLabel =
    place ?? (lat !== null && lng !== null ? `${lat.toFixed(4)}, ${lng.toFixed(4)}` : 'their route');

  // Group push (if convoy active)
  if (eventId) {
    const tokens = await deps.getConvoyPushTokens(eventId, uid);
    if (tokens.length > 0) {
      try {
        const pushRes = await deps.sendExpoPush(tokens, {
          title: `SOS: ${rider.name}`,
          body: `${rider.name} needs help near ${placeLabel}.`,
          channelId: 'sos_critical',
          data: {
            type: 'rider_down',
            incidentId,
            riderId: uid,
            riderName: rider.name,
            riderPhone: rider.phone,
            liveToken: track.token,
            lat,
            lng,
            // The app reads these from the route (a tap only hands over the route string).
            route: riderDownRoute({ incidentId, riderName: rider.name, riderPhone: rider.phone, lat, lng, token: track.token }),
          },
        });
        await deps.insertAction({
          incidentId,
          userId: uid,
          kind: 'push_group',
          targetLabel: `Group riders (${pushRes.okCount})`,
          status: pushRes.okCount > 0 ? 'delivered' : 'failed',
        });
      } catch {
        await deps.insertAction({
          incidentId,
          userId: uid,
          kind: 'push_group',
          targetLabel: `Group riders (${tokens.length})`,
          status: 'failed',
        });
      }
    }
  }

  // Emergency contacts SMS (only smsEnabled === true)
  const contacts = (await deps.getEnabledContacts(uid)).filter((c) => c.smsEnabled);
  const smsBody = buildAlertSmsBody({
    language: rider.language,
    name: rider.name,
    place: placeLabel,
    link: liveLink,
    phone: rider.phone,
    emergencyNumber: deps.emergencyNumber ?? null,
    prefix: deps.smsPrefix,
  });

  for (const c of contacts) {
    const label = c.relationship ? `${c.name} (${c.relationship})` : c.name;
    try {
      const sent = await deps.sendSms(c.phoneE164, smsBody);
      await deps.insertAction({
        incidentId,
        userId: uid,
        kind: 'sms',
        targetLabel: label,
        targetContactId: c.id,
        providerSid: sent.sid,
        status: sent.status,
      });
    } catch {
      await deps.insertAction({
        incidentId,
        userId: uid,
        kind: 'sms',
        targetLabel: label,
        targetContactId: c.id,
        status: 'failed',
      });
    }
  }

  const incident = await deps.finishIncident(uid, incidentId, nowIso);
  const actions = await deps.listActions(incidentId);
  return json(200, {
    idempotent: false,
    incident,
    liveTrackToken: track.token,
    liveTrackExpiresAt: track.expiresAt,
    actions,
  });
}

