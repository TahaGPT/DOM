/**
 * live-track Edge Function (F3.5):
 *   - GET ?token=<token>:
 *       - 404 if token not found
 *       - 410 if expired or stopped (returns ended metadata without live channel JWT)
 *       - 200 with `{ displayName, phone, channel, expiresAt, lat, lng, battery, lastSeenAt, seenAt, replyStatus, realtimeJwt }`
 *       - Records `seen_at` once per token on first open (§14)
 *   - POST ?token=<token>:
 *       - Records contact reply (`on_my_way` | `call_me` | `cant_come`) and inserts an `incident_actions` row (§14)
 */

export type ReplyKind = 'on_my_way' | 'call_me' | 'cant_come';

export type LiveTrackRow = {
  id: string;
  incidentId: string;
  userId: string;
  token: string;
  expiresAt: string;
  stoppedAt: string | null;
  lastLat: number | null;
  lastLng: number | null;
  lastBattery: number | null;
  lastSeenAt: string | null;
  seenAt: string | null;
  replyStatus: ReplyKind | null;
};

export type LiveTrackDeps = {
  now?: () => number;
  getTrackByToken: (token: string) => Promise<LiveTrackRow | null>;
  getRiderSummary: (uid: string) => Promise<{ displayName: string; phone: string }>;
  markSeenOnce: (token: string, seenAtIso: string) => Promise<void>;
  recordReply: (token: string, reply: ReplyKind, repliedAtIso: string) => Promise<void>;
  insertIncidentAction: (row: {
    incidentId: string;
    userId: string;
    kind: 'seen' | 'reply';
    targetLabel: string;
    detail?: string | null;
  }) => Promise<void>;
  /** null when no signing secret is configured: the page then polls instead of subscribing. */
  signRealtimeJwt: (channel: string, expiresAtIso: string) => Promise<string | null>;
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    // never cache: a stale "active"/"ended" state on a family member's phone would be dangerous
    headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

const VALID_REPLIES = new Set<ReplyKind>(['on_my_way', 'call_me', 'cant_come']);

const REPLY_LABELS: Record<ReplyKind, string> = {
  on_my_way: 'On my way',
  call_me: 'Call me',
  cant_come: "Can't come right now",
};

export async function handle(req: Request, deps: LiveTrackDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

  const url = new URL(req.url);
  const token = (url.searchParams.get('token') ?? '').trim();
  if (!token) return json(400, { error: 'missing_token' });

  const track = await deps.getTrackByToken(token);
  if (!track) return json(404, { error: 'not_found' });

  const nowMs = deps.now ? deps.now() : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresMs = Date.parse(track.expiresAt);
  const expired = track.stoppedAt !== null || (Number.isFinite(expiresMs) && nowMs >= expiresMs);

  const rider = await deps.getRiderSummary(track.userId);

  if (expired) {
    return json(410, {
      error: 'expired',
      reason: track.stoppedAt ? 'resolved' : 'timeout',
      resolvedAt: track.stoppedAt,
      displayName: rider.displayName,
    });
  }

  if (req.method === 'GET') {
    let seenAt = track.seenAt;
    if (!seenAt) {
      seenAt = nowIso;
      await deps.markSeenOnce(token, seenAt);
      await deps.insertIncidentAction({
        incidentId: track.incidentId,
        userId: track.userId,
        kind: 'seen',
        targetLabel: 'Seen by emergency contact',
      });
    }

    const channel = `live:${token}`;
    const realtimeJwt = await deps.signRealtimeJwt(channel, track.expiresAt);

    return json(200, {
      displayName: rider.displayName,
      phone: rider.phone,
      channel,
      expiresAt: track.expiresAt,
      lat: track.lastLat,
      lng: track.lastLng,
      battery: track.lastBattery,
      lastSeenAt: track.lastSeenAt,
      seenAt,
      replyStatus: track.replyStatus,
      realtimeJwt,
    });
  }

  if (req.method === 'POST') {
    let payload: { reply?: string } = {};
    try {
      payload = (await req.json()) as { reply?: string };
    } catch {
      return json(400, { error: 'invalid_json' });
    }
    const reply = payload.reply as ReplyKind;
    if (!VALID_REPLIES.has(reply)) {
      return json(400, { error: 'invalid_reply' });
    }

    // Same reply again (double tap, page reload): acknowledge without adding another row to the rider's screen.
    if (track.replyStatus === reply) return json(200, { ok: true, reply, repliedAt: nowIso, duplicate: true });

    await deps.recordReply(token, reply, nowIso);
    await deps.insertIncidentAction({
      incidentId: track.incidentId,
      userId: track.userId,
      kind: 'reply',
      targetLabel: REPLY_LABELS[reply],
      detail: reply,
    });

    return json(200, { ok: true, reply, repliedAt: nowIso });
  }

  return json(405, { error: 'method_not_allowed' });
}

