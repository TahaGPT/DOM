/**
 * push-fanout (F4.1/F4.2; reused by F4.5 for convoy alerts). Every kind is verified against the database, so a client
 * can only trigger notifications that are true:
 *   event_update   { eventId, updateIds[] }  host only → going/maybe riders (never the author)
 *   rsvp_promoted  { eventId, userIds[] }    any rider; each target must have become 'going' in the last 2 minutes
 *   rsvp_decision  { eventId, userIds[] }    host only; each target gets its current status (going/waitlist/declined)
 *   rsvp_request   { eventId }               the caller must be 'pending'; notifies the host

 *   convoy_alert   { eventId, riderId, state }  only the ride's notifier (Lead, else host, else Sweep, who is sharing);
 *                  words are written here, never taken from the phone; behind/ahead → that rider, signal_lost/stopped → leaders
 *   ride_started   { eventId }               host only, ride must be live → checked-in riders (F4.3)
 * One message per device token, de-duplicated. Returns how many devices Expo accepted.
 */
export type FanoutDeps = {
  userIdFor: (authorization: string) => Promise<string | null>;
  getEvent: (eventId: string) => Promise<{ hostId: string; title: string; status?: string } | null>;
  getUpdates: (eventId: string, ids: string[]) => Promise<{ id: string; body: string }[]>;
  /** user ids with status going/maybe */
  getAudience: (eventId: string) => Promise<string[]>;
  tokensFor: (userIds: string[]) => Promise<string[]>;
  /** user ids who have checked in on ride day */
  checkedIn: (eventId: string) => Promise<string[]>;
  /** current RSVP rows for these users (status + when it last changed) */
  attendeeStatus: (eventId: string, userIds: string[]) => Promise<{ userId: string; status: string; updatedAt: string }[]>;
  displayName: (userId: string) => Promise<string>;
  /** the people on a live ride who are sharing right now (active convoy session, going/maybe) with their role */
  sharingMembers: (eventId: string) => Promise<{ userId: string; role: string }[]>;
  now?: () => number;
  send: (messages: { to: string; title: string; body: string; data: Record<string, unknown> }[]) => Promise<number>;
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const seen = new Set<string>();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function handleFanout(req: Request, deps: FanoutDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  const uid = await deps.userIdFor(req.headers.get('authorization') ?? '');
  if (!uid) return json(401, { error: 'not_signed_in' });
  let body: { kind?: string; eventId?: string; updateIds?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  const kinds = ['event_update', 'rsvp_promoted', 'rsvp_decision', 'rsvp_request', 'ride_started', 'convoy_alert'];
  if (!kinds.includes(String(body.kind))) return json(400, { error: 'unknown_kind' });
  const eventId = String(body.eventId ?? '');
  if (!UUID.test(eventId)) return json(400, { error: 'invalid_request' });
  const event = await deps.getEvent(eventId);
  if (!event) return json(404, { error: 'event_not_found' });
  const route = `/event/${eventId}`;
  const pushTo = async (userIds: string[], text: string, extra: Record<string, unknown> = {}) => {
    const tokens = [...new Set(await deps.tokensFor(userIds))];
    if (tokens.length === 0) return json(200, { sent: 0, devices: 0 });
    const sent = await deps.send(tokens.map((to) => ({ to, title: event.title, body: text, data: { type: body.kind, eventId, route, ...extra } })));
    return json(200, { sent, devices: tokens.length });
  };
  const targets = Array.isArray((body as { userIds?: unknown }).userIds)
    ? ((body as { userIds: unknown[] }).userIds.filter((x): x is string => typeof x === 'string' && UUID.test(x)).slice(0, 20))
    : [];
  const nowMs = deps.now ? deps.now() : Date.now();

  if (body.kind === 'convoy_alert') {
    if (event.status !== 'live') return json(409, { error: 'not_live' });
    const b = body as { riderId?: unknown; state?: unknown };
    const state = String(b.state ?? '');
    const riderId = String(b.riderId ?? '');
    if (!UUID.test(riderId) || !['behind', 'ahead', 'signal_lost', 'stopped'].includes(state)) return json(400, { error: 'invalid_request' });
    const members = await deps.sharingMembers(eventId);
    const lead = members.find((m) => m.role === 'lead')?.userId;
    const host = members.find((m) => m.userId === event.hostId)?.userId;
    const sweep = members.find((m) => m.role === 'sweep')?.userId;
    const notifier = [lead, host, sweep].find((x): x is string => !!x);
    if (notifier !== uid) return json(403, { error: 'not_notifier' });
    if (riderId === uid || !members.some((m) => m.userId === riderId)) return json(400, { error: 'invalid_request' });
    const name = await deps.displayName(riderId);
    // one push per (ride, rider, state) every 5 minutes, even if the phone asks again
    const dedup = `${eventId}|${riderId}|${state}|${Math.floor(nowMs / 300_000)}`;
    if (seen.has(dedup)) return json(200, { sent: 0, devices: 0, duplicate: true });
    seen.add(dedup);
    if (seen.size > 500) seen.clear();
    if (state === 'behind') return pushTo([riderId], 'You are falling behind the group.', { riderId, state });
    if (state === 'ahead') return pushTo([riderId], 'You are well ahead of the group. Ease off or wait at the next stop.', { riderId, state });
    const leaders = [...new Set([lead, host, sweep].filter((x): x is string => !!x && x !== uid))];
    return pushTo(leaders, state === 'signal_lost' ? `Lost signal from ${name}.` : `${name} has been stopped for a while, away from the group.`, { riderId, state });
  }
  if (body.kind === 'ride_started') {
    if (event.hostId !== uid) return json(403, { error: 'not_host' });
    if (event.status !== 'live') return json(409, { error: 'not_live' });
    const here = (await deps.checkedIn(eventId)).filter((u) => u !== uid);
    if (here.length === 0) return json(200, { sent: 0, devices: 0 });
    return pushTo(here, 'The ride has started. Ride safe!');
  }
  if (body.kind === 'rsvp_promoted') {
    const rows = await deps.attendeeStatus(eventId, targets);
    const fresh = rows.filter((r) => r.status === 'going' && nowMs - Date.parse(r.updatedAt) < 2 * 60_000).map((r) => r.userId);
    if (fresh.length === 0) return json(200, { sent: 0, devices: 0 });
    return pushTo(fresh, 'A seat opened up — you are going now.');
  }
  if (body.kind === 'rsvp_decision') {
    if (event.hostId !== uid) return json(403, { error: 'not_host' });
    const rows = await deps.attendeeStatus(eventId, targets);
    let sent = 0;
    for (const r of rows) {
      const text =
        r.status === 'going' ? 'The host approved you — you are going.'
        : r.status === 'waitlist' ? 'The host approved you. The ride is full, so you are on the waitlist.'
        : r.status === 'declined' ? 'The host could not accept you for this ride.'
        : null;
      if (!text) continue;
      const res = (await (await pushTo([r.userId], text)).json()) as { sent: number };
      sent += res.sent;
    }
    return json(200, { sent });
  }
  if (body.kind === 'rsvp_request') {
    const [me] = await deps.attendeeStatus(eventId, [uid]);
    if (!me || me.status !== 'pending') return json(403, { error: 'not_pending' });
    return pushTo([event.hostId], `${await deps.displayName(uid)} asked to join. Approve or decline in Manage ride.`, { route: `/event/manage/${eventId}` });
  }

  // event_update
  const ids = Array.isArray(body.updateIds) ? body.updateIds.filter((x): x is string => typeof x === 'string' && UUID.test(x)).slice(0, 10) : [];
  if (ids.length === 0) return json(400, { error: 'invalid_request' });
  if (event.hostId !== uid) return json(403, { error: 'not_host' });

  const updates = await deps.getUpdates(eventId, ids);
  const audience = (await deps.getAudience(eventId)).filter((u) => u !== uid);
  const tokens = [...new Set(await deps.tokensFor(audience))];
  if (updates.length === 0 || tokens.length === 0) return json(200, { sent: 0, devices: tokens.length });

  const messages = updates.flatMap((u) =>
    tokens.map((to) => ({ to, title: event.title, body: u.body, data: { type: 'event_update', eventId, updateId: u.id, route: `/event/${eventId}` } })),
  );
  const sent = await deps.send(messages);
  return json(200, { sent, devices: tokens.length });
}
