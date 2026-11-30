/** Messages on the private ride channel (F4.4). Broadcast only: nothing here is ever written to the database. */
export type PosMessage = {
  uid: string;
  /** sender's clock when sent; only compared with the same sender's earlier messages */
  sentAt: number;
  /** how old the GPS fix already was when sent (so a re-sent fix never looks fresh) */
  fixAgeMs: number;
  lat: number;
  lng: number;
  /** m/s, -1 unknown */
  speed: number;
  /** degrees, -1 unknown */
  heading: number;
  /** metres, -1 unknown */
  acc: number;
  /** 0–100 */
  battery: number | null;
};

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Anything malformed is dropped: another phone's data is never trusted to be well-formed. */
export function parsePos(p: unknown): PosMessage | null {
  const m = p as Partial<PosMessage> | null;
  if (!m || typeof m.uid !== 'string' || !num(m.sentAt) || !num(m.fixAgeMs) || !num(m.lat) || !num(m.lng)) return null;
  if (Math.abs(m.lat) > 90 || Math.abs(m.lng) > 180) return null;
  const or = (v: unknown) => (num(v) ? v : -1);
  const battery = num(m.battery) && m.battery >= 0 && m.battery <= 100 ? Math.round(m.battery) : null;
  return { uid: m.uid, sentAt: m.sentAt, fixAgeMs: Math.max(0, m.fixAgeMs), lat: m.lat, lng: m.lng, speed: or(m.speed), heading: or(m.heading), acc: or(m.acc), battery };
}
