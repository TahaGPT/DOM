/**
 * push-fanout (F4.1; reused by F4.5 for convoy alerts). POST { kind: 'event_update', eventId, updateIds[] }.
 * Only the ride's host may call it. Sends each update as a push to attendees who are going or maybe (never the
 * author), one message per device token, de-duplicated. Returns how many devices Expo accepted.
 */
export type FanoutDeps = {
  userIdFor: (authorization: string) => Promise<string | null>;
  getEvent: (eventId: string) => Promise<{ hostId: string; title: string } | null>;
  getUpdates: (eventId: string, ids: string[]) => Promise<{ id: string; body: string }[]>;
  /** user ids with status going/maybe */
  getAudience: (eventId: string) => Promise<string[]>;
  tokensFor: (userIds: string[]) => Promise<string[]>;
  send: (messages: { to: string; title: string; body: string; data: Record<string, unknown> }[]) => Promise<number>;
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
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
  if (body.kind !== 'event_update') return json(400, { error: 'unknown_kind' });
  const eventId = String(body.eventId ?? '');
  const ids = Array.isArray(body.updateIds) ? body.updateIds.filter((x): x is string => typeof x === 'string' && UUID.test(x)).slice(0, 10) : [];
  if (!UUID.test(eventId) || ids.length === 0) return json(400, { error: 'invalid_request' });

  const event = await deps.getEvent(eventId);
  if (!event || event.hostId !== uid) return json(403, { error: 'not_host' });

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
