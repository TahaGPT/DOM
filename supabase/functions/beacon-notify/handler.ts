/**
 * beacon-notify Edge Function (F7.7): the "reached safely" message. Signed-in riders only.
 * POST { kind: 'arrived' } → sends ONE text to each person the rider chose, once per beacon (the claim is atomic, so a retry,
 * a double tap or a second phone cannot send it twice), then removes their numbers. If no SMS service is set up, nothing is
 * claimed and the answer says so, so the app can offer to send the message from the rider's own phone instead.
 * The start message is never sent from here: the rider sends it themselves from their own messages app.
 */
export type ClaimedArrival = { id: string; riderName: string; destLabel: string | null; arrivedAt: string; recipients: { name: string; phone: string }[] };

export type BeaconNotifyDeps = {
  getUserId: (req: Request) => Promise<string | null>;
  smsAvailable: () => boolean;
  /** atomically marks the rider's latest un-notified arrival as notified, and returns it (null if there is none or someone else claimed it) */
  claimArrival: (userId: string) => Promise<ClaimedArrival | null>;
  sendSms: (to: string, body: string) => Promise<{ ok: boolean }>;
  /** removes the phone numbers from the finished beacon */
  scrubRecipients: (beaconId: string) => Promise<void>;
};

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

/** "3:36 PM" in Pakistan time (UTC+5, no daylight saving) */
export function pktTime(iso: string): string {
  const d = new Date(Date.parse(iso) + 5 * 3600_000);
  const h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Factual wording: where they arrived and when, nothing more. */
export function arrivalMessage(a: Pick<ClaimedArrival, 'riderName' | 'destLabel' | 'arrivedAt'>): string {
  const where = a.destLabel ? ` ${a.destLabel}` : ' their destination';
  return `DOM: ${a.riderName} reached${where} safely at ${pktTime(a.arrivedAt)} ✓`;
}

export async function handle(req: Request, deps: BeaconNotifyDeps): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'method' });
  const userId = await deps.getUserId(req);
  if (!userId) return json(401, { error: 'unauthorized' });
  let body: { kind?: string } = {};
  try {
    body = (await req.json()) as { kind?: string };
  } catch {
    return json(400, { error: 'bad_request' });
  }
  if (body.kind !== 'arrived') return json(400, { error: 'bad_request' });
  if (!deps.smsAvailable()) return json(200, { smsAvailable: false, sent: 0, failed: 0 });

  const a = await deps.claimArrival(userId);
  if (!a) return json(200, { smsAvailable: true, sent: 0, failed: 0, already: true });
  const message = arrivalMessage(a);
  let sent = 0;
  let failed = 0;
  const results: { name: string; ok: boolean }[] = [];
  for (const r of a.recipients) {
    let ok = false;
    try {
      ok = (await deps.sendSms(r.phone, message)).ok;
    } catch {
      ok = false;
    }
    results.push({ name: r.name, ok });
    if (ok) sent++;
    else failed++;
  }
  await deps.scrubRecipients(a.id).catch(() => {});
  // phone numbers never go back out; the message text is returned so the app can offer a manual send for anyone who failed
  return json(200, { smsAvailable: true, sent, failed, results, message });
}
