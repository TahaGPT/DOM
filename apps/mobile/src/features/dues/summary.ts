/** What needs the rider's attention (F6.6). Pure: the day is passed in. */
import { expiryOf, type Expiry } from '@/features/documents/expiry';
import type { BikeDues, Challan } from './types';

export const unpaid = (d: BikeDues): Challan[] => d.challans.filter((c) => !c.paid);
export const unpaidTotal = (d: BikeDues): number => unpaid(d).reduce((s, c) => s + (c.amountPkr ?? 0), 0);

export type DueItem =
  | { kind: 'token'; bikeId: string; bikeLabel: string; expiry: Expiry }
  | { kind: 'challan'; bikeId: string; bikeLabel: string; count: number; totalPkr: number };

/** Token tax within 30 days (or already past), and any unpaid challan, most urgent first. A paid challan never appears. */
export function attentionItems(all: BikeDues[], today: Date = new Date()): DueItem[] {
  const out: DueItem[] = [];
  for (const d of all) {
    const e = expiryOf(d.tokenPaidUntil, today);
    if (e.level === 'caution' || e.level === 'sos' || e.level === 'expired') out.push({ kind: 'token', bikeId: d.bikeId, bikeLabel: d.bikeLabel, expiry: e });
    const u = unpaid(d);
    if (u.length > 0) out.push({ kind: 'challan', bikeId: d.bikeId, bikeLabel: d.bikeLabel, count: u.length, totalPkr: unpaidTotal(d) });
  }
  const rank = (i: DueItem) => (i.kind === 'challan' ? 0 : (i.expiry.daysLeft ?? 0) < 0 ? -1 : (i.expiry.daysLeft ?? 0) + 1);
  return out.sort((a, b) => rank(a) - rank(b));
}
