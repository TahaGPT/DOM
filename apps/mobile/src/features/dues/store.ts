/**
 * Dues the rider has entered (F6.6): token tax paid-until date and e-challans. Everything stays on this phone;
 * no CNIC, no plate number lookup, nothing sent anywhere. This module must never import Supabase, analytics or the network.
 */
import { kv } from '@/lib/kv';
import type { BikeDues, Challan } from './types';

const KEY = 'dues.v1';
const read = (): Record<string, BikeDues> => {
  const v = kv.getJson<Record<string, BikeDues>>(KEY, {});
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
};
const write = (m: Record<string, BikeDues>) => kv.set(KEY, JSON.stringify(m));
const blank = (bikeId: string, bikeLabel: string): BikeDues => ({ bikeId, bikeLabel, tokenPaidUntil: null, tokenUpdatedAt: null, reminderIds: [], challans: [] });
const newId = () => `c${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

export const allDues = (): BikeDues[] => Object.values(read());
export const getDues = (bikeId: string, bikeLabel = ''): BikeDues => read()[bikeId] ?? blank(bikeId, bikeLabel);

function update(bikeId: string, bikeLabel: string, fn: (d: BikeDues) => BikeDues): BikeDues {
  const all = read();
  const next = fn({ ...(all[bikeId] ?? blank(bikeId, bikeLabel)), bikeLabel: bikeLabel || all[bikeId]?.bikeLabel || '' });
  write({ ...all, [bikeId]: next });
  return next;
}

export const setTokenPaidUntil = (bikeId: string, bikeLabel: string, day: string | null, now = Date.now()): BikeDues =>
  update(bikeId, bikeLabel, (d) => ({ ...d, tokenPaidUntil: day, tokenUpdatedAt: day ? now : null }));

export const setReminderIds = (bikeId: string, ids: string[]): void => {
  const all = read();
  if (all[bikeId]) write({ ...all, [bikeId]: { ...all[bikeId]!, reminderIds: ids } });
};

export const addChallan = (bikeId: string, bikeLabel: string, c: Pick<Challan, 'number' | 'amountPkr' | 'date'>): Challan => {
  const challan: Challan = { id: newId(), number: c.number.trim().slice(0, 40), amountPkr: c.amountPkr, date: c.date, paid: false, paidOn: null };
  update(bikeId, bikeLabel, (d) => ({ ...d, challans: [...d.challans, challan] }));
  return challan;
};

export const setChallanPaid = (bikeId: string, id: string, paid: boolean, today: string): void => {
  const all = read();
  const d = all[bikeId];
  if (!d) return;
  write({ ...all, [bikeId]: { ...d, challans: d.challans.map((c) => (c.id === id ? { ...c, paid, paidOn: paid ? today : null } : c)) } });
};

export const removeChallan = (bikeId: string, id: string): Challan | null => {
  const all = read();
  const d = all[bikeId];
  const gone = d?.challans.find((c) => c.id === id) ?? null;
  if (d && gone) write({ ...all, [bikeId]: { ...d, challans: d.challans.filter((c) => c.id !== id) } });
  return gone;
};

export const restoreChallan = (bikeId: string, c: Challan): void => {
  const all = read();
  const d = all[bikeId];
  if (d && !d.challans.some((x) => x.id === c.id)) write({ ...all, [bikeId]: { ...d, challans: [...d.challans, c] } });
};

export const deleteAllDues = (): void => write({});
