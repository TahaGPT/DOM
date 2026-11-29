/**
 * rescue-notify Edge Function (F3.8):
 *   - POST /rescue-notify
 *   - Body: { token: string; lat?: number | null; lng?: number | null; lang?: 'en' | 'ur' }
 *   - Rate limit: max 3 notified scans per tag per hour.
 *   - SMS template: "Someone scanned Ali's DOM rescue tag near <map link> at 18:10"
 */

export type RescueNotifyBody = {
  token: string;
  lat?: number | null;
  lng?: number | null;
  lang?: 'en' | 'ur';
};

export type RescueTagRecord = {
  id: string;
  riderId: string;
  firstName: string;
  active: boolean;
  revokedAt: string | null;
  contacts: Array<{ id: string; name: string; phoneE164: string | null }>;
};

export type RescueNotifyDeps = {
  now?: () => number;
  findTagByToken: (token: string) => Promise<RescueTagRecord | null>;
  countRecentNotifications: (tagId: string, sinceIso: string) => Promise<number>;
  recordNotifiedScan: (tagId: string) => Promise<void>;
  sendSms: (to: string, body: string) => Promise<{ sid: string | null; ok: boolean }>;
  smsPrefix?: string;
};

export const MAX_NOTIFICATIONS_PER_HOUR = 3;

/** Pakistan time (Edge Functions run in UTC). */
export function formatRescueTime(ms: number, timeZone = 'Asia/Karachi'): string {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(new Date(ms));
}

export function buildRescueSmsBody(params: {
  firstName: string;
  lat?: number | null;
  lng?: number | null;
  timeStr: string;
  lang?: 'en' | 'ur';
  prefix?: string;
}): string {
  const name = params.firstName.trim() || 'Rider';
  const hasCoords =
    typeof params.lat === 'number' &&
    Number.isFinite(params.lat) &&
    typeof params.lng === 'number' &&
    Number.isFinite(params.lng);
  const locationText = hasCoords
    ? `https://maps.google.com/?q=${params.lat},${params.lng}`
    : 'an unknown location';

  const pre = params.prefix ?? '';
  if (params.lang === 'ur') {
    return `${pre}کسی نے ${name} کا DOM ریسکیو ٹیگ ${locationText} کے قریب ${params.timeStr} پر اسکین کیا۔`;
  }
  return `${pre}Someone scanned ${name}'s DOM rescue tag near ${locationText} at ${params.timeStr}`;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type, authorization, apikey',
    },
  });
}

export async function handleRescueNotify(
  req: Request,
  deps: RescueNotifyDeps,
): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'POST, OPTIONS',
        'access-control-allow-headers': 'content-type, authorization, apikey',
      },
    });
  }

  if (req.method !== 'POST') {
    return json(405, { error: 'Method not allowed' });
  }

  let body: RescueNotifyBody;
  try {
    body = (await req.json()) as RescueNotifyBody;
  } catch {
    return json(400, { error: 'Bad JSON' });
  }

  const token = (body.token ?? '').trim();
  if (!token) {
    return json(400, { error: 'token required' });
  }

  const lat = typeof body.lat === 'number' && Number.isFinite(body.lat) && Math.abs(body.lat) <= 90 ? body.lat : null;
  const lng = typeof body.lng === 'number' && Number.isFinite(body.lng) && Math.abs(body.lng) <= 180 ? body.lng : null;
  body = { ...body, lat: lat !== null && lng !== null ? lat : null, lng: lat !== null && lng !== null ? lng : null };

  const tag = await deps.findTagByToken(token);
  if (!tag || !tag.active || tag.revokedAt !== null) {
    return json(404, { error: 'Tag not active' });
  }

  const nowMs = deps.now ? deps.now() : Date.now();
  const oneHourAgoIso = new Date(nowMs - 60 * 60 * 1000).toISOString();
  const recentCount = await deps.countRecentNotifications(tag.id, oneHourAgoIso);

  if (recentCount >= MAX_NOTIFICATIONS_PER_HOUR) {
    return json(429, { error: 'Rate limit exceeded', maxPerHour: MAX_NOTIFICATIONS_PER_HOUR });
  }

  const timeStr = formatRescueTime(nowMs);
  const smsBody = buildRescueSmsBody({
    firstName: tag.firstName,
    lat: body.lat,
    lng: body.lng,
    timeStr,
    lang: body.lang === 'ur' ? 'ur' : 'en',
    prefix: deps.smsPrefix,
  });

  let sentCount = 0;
  let failedCount = 0;

  for (const contact of tag.contacts) {
    if (!contact.phoneE164) continue;
    const res = await deps.sendSms(contact.phoneE164, smsBody);
    if (res.ok) sentCount += 1;
    else failedCount += 1;
  }

  await deps.recordNotifiedScan(tag.id);

  // ok is true only if at least one SMS was accepted, so the page never claims "sent" when nothing went out.
  return json(200, {
    ok: sentCount > 0,
    sentCount,
    failedCount,
  });
}

