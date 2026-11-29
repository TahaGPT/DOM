/**
 * push-fanout Edge Function (F4.1):
 *   - POST /push-fanout
 *   - Body: { eventId: string; title: string; body: string; updateId?: string }
 *   - Verifies caller is the host of eventId.
 *   - Fans out Expo push notifications to going + maybe attendees only, deduplicating tokens.
 */

export type PushFanoutBody = {
  eventId: string;
  title: string;
  body: string;
  updateId?: string;
};

export type PushFanoutDeps = {
  userIdFor: (authorization: string) => Promise<string | null>;
  getEventHostId: (eventId: string) => Promise<string | null>;
  getAttendeeTokens: (eventId: string) => Promise<Array<{ userId: string; token: string }>>;
  sendPushBatch: (
    messages: Array<{ to: string; title: string; body: string; data: Record<string, unknown> }>,
  ) => Promise<boolean>;
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export async function handlePushFanout(
  req: Request,
  deps: PushFanoutDeps,
): Promise<Response> {
  if (req.method !== 'POST') {
    return json(405, { error: 'Method not allowed' });
  }

  const auth = req.headers.get('authorization') ?? '';
  const uid = await deps.userIdFor(auth);
  if (!uid) return json(401, { error: 'Unauthorized' });

  let body: PushFanoutBody;
  try {
    body = (await req.json()) as PushFanoutBody;
  } catch {
    return json(400, { error: 'Bad JSON' });
  }

  if (!body.eventId || !body.title || !body.body) {
    return json(400, { error: 'eventId, title, and body required' });
  }

  const hostId = await deps.getEventHostId(body.eventId);
  if (!hostId) return json(404, { error: 'Event not found' });
  if (hostId !== uid) return json(403, { error: 'Forbidden' });

  const rawRows = await deps.getAttendeeTokens(body.eventId);
  const seenTokens = new Set<string>();
  const uniqueTokens: string[] = [];

  for (const row of rawRows) {
    if (!row.token || row.userId === hostId) continue;
    if (seenTokens.has(row.token)) continue;
    seenTokens.add(row.token);
    uniqueTokens.push(row.token);
  }

  if (uniqueTokens.length === 0) {
    return json(200, { ok: true, sentCount: 0 });
  }

  const messages = uniqueTokens.map((to) => ({
    to,
    title: body.title,
    body: body.body,
    data: {
      eventId: body.eventId,
      updateId: body.updateId ?? null,
      url: `dom://event/${body.eventId}`,
    },
  }));

  const ok = await deps.sendPushBatch(messages);
  return json(200, { ok, sentCount: ok ? uniqueTokens.length : 0 });
}
