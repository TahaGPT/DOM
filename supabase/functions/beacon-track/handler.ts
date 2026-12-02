/**
 * beacon-track Edge Function (F7.7): what the Family Beacon page shows. Public (the long random token in the link is the credential).
 *   GET ?token=…
 *     404  unknown token
 *     410  the beacon was stopped or ran out: no position is returned once it has ended
 *     200  { status: 'active', … position, battery, destination … }
 *          { status: 'arrived', arrivedAt, destination label }  ← no position after arrival
 * Never cached: a stale "active" on a worried parent's phone would be worse than a slow page.
 */
export type BeaconRow = {
  userId: string;
  expiresAt: string;
  arrivedAt: string | null;
  stoppedAt: string | null;
  destLat: number | null;
  destLng: number | null;
  destLabel: string | null;
  lastLat: number | null;
  lastLng: number | null;
  lastBattery: number | null;
  lastSpeedKmh: number | null;
  lastSeenAt: string | null;
};

export type BeaconTrackDeps = {
  now?: () => number;
  getBeaconByToken: (token: string) => Promise<BeaconRow | null>;
  getRiderName: (userId: string) => Promise<string>;
};

/** after arriving the page keeps saying "Arrived ✓" for this long, then the link ends */
export const ARRIVED_VISIBLE_MS = 12 * 60 * 60 * 1000;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function handle(req: Request, deps: BeaconTrackDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'GET') return json(405, { error: 'method' });
  const token = (new URL(req.url).searchParams.get('token') ?? '').trim();
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return json(400, { error: 'missing_token' });

  const b = await deps.getBeaconByToken(token);
  if (!b) return json(404, { error: 'not_found' });
  const nowMs = deps.now ? deps.now() : Date.now();
  const displayName = await deps.getRiderName(b.userId);
  const destination = b.destLabel ? { label: b.destLabel, lat: b.destLat, lng: b.destLng } : null;

  if (b.arrivedAt) {
    if (nowMs - Date.parse(b.arrivedAt) > ARRIVED_VISIBLE_MS) return json(410, { error: 'expired', reason: 'timeout', displayName });
    return json(200, { status: 'arrived', displayName, arrivedAt: b.arrivedAt, destination: destination ? { label: destination.label } : null });
  }
  if (b.stoppedAt) return json(410, { error: 'expired', reason: 'stopped', displayName, endedAt: b.stoppedAt });
  if (nowMs >= Date.parse(b.expiresAt)) return json(410, { error: 'expired', reason: 'timeout', displayName });

  return json(200, {
    status: 'active',
    displayName,
    destination,
    expiresAt: b.expiresAt,
    lat: b.lastLat,
    lng: b.lastLng,
    battery: b.lastBattery,
    speedKmh: b.lastSpeedKmh,
    lastSeenAt: b.lastSeenAt,
  });
}
