/**
 * Service history, reminder intervals and the fuel log (F6.3). These are personal records, so they live ON THIS PHONE
 * (like the papers wallet): they work with no signal and nothing is uploaded. Only the odometer comes from the server,
 * which adds each recorded ride's distance to the bike. A lost or wiped phone loses this history.
 * This module must never import Supabase, analytics or the network (checked by a test).
 */
import { kv } from '@/lib/kv';
import type { ServiceType } from '@dom/engine/maintenance';

export type ServiceRecord = { id: string; bikeId: string; type: ServiceType; doneOn: string; odometerKm: number; costPkr: number | null; workshop: string | null; note: string | null };
export type ReminderRule = { id: string; bikeId: string; type: ServiceType; intervalKm: number | null; intervalDays: number | null; baseKm: number; baseDate: string };
export type FuelFill = { id: string; bikeId: string; filledOn: string; litres: number; costPkr: number | null; odometerKm: number; fullTank: boolean };

type Book = { records: ServiceRecord[]; rules: ReminderRule[]; fills: FuelFill[] };
const KEY = 'maintenance.v1';
const EMPTY: Book = { records: [], rules: [], fills: [] };

const read = (): Book => {
  const b = kv.getJson<Book | null>(KEY, null);
  return b && Array.isArray(b.records) && Array.isArray(b.rules) && Array.isArray(b.fills) ? b : { ...EMPTY };
};
const write = (b: Book) => kv.set(KEY, JSON.stringify(b));
const newId = (): string => `m${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

/** Everything saved for every bike on this phone (for the stats and export screens). */
export const readAllMaintenance = (): Book => read();

export async function fetchMaintenance(bikeId: string): Promise<Book> {
  const b = read();
  const byDate = <T extends { doneOn?: string; filledOn?: string; odometerKm: number }>(x: T, y: T) => ((y.doneOn ?? y.filledOn ?? '') > (x.doneOn ?? x.filledOn ?? '') ? 1 : (y.doneOn ?? y.filledOn ?? '') < (x.doneOn ?? x.filledOn ?? '') ? -1 : y.odometerKm - x.odometerKm);
  return {
    records: b.records.filter((r) => r.bikeId === bikeId).sort(byDate),
    rules: b.rules.filter((r) => r.bikeId === bikeId),
    fills: b.fills.filter((f) => f.bikeId === bikeId).sort((x, y) => y.odometerKm - x.odometerKm),
  };
}

export async function addRecord(input: Omit<ServiceRecord, 'id'>): Promise<ServiceRecord> {
  const r: ServiceRecord = { ...input, id: newId(), workshop: input.workshop?.slice(0, 80) || null, note: input.note?.slice(0, 200) || null };
  const b = read();
  write({ ...b, records: [...b.records, r] });
  return r;
}

export async function deleteRecord(id: string): Promise<void> {
  const b = read();
  write({ ...b, records: b.records.filter((r) => r.id !== id) });
}

/** Delete can be undone: the same entry (same id) is put back. */
export async function restoreRecord(r: ServiceRecord): Promise<void> {
  const b = read();
  if (!b.records.some((x) => x.id === r.id)) write({ ...b, records: [...b.records, r] });
}

export async function saveRule(r: { bikeId: string; type: ServiceType; intervalKm: number | null; intervalDays: number | null; baseKm: number; baseDate: string }): Promise<ReminderRule> {
  const b = read();
  const old = b.rules.find((x) => x.bikeId === r.bikeId && x.type === r.type);
  const rule: ReminderRule = { ...r, id: old?.id ?? newId() };
  write({ ...b, rules: old ? b.rules.map((x) => (x.id === old.id ? rule : x)) : [...b.rules, rule] });
  return rule;
}

export async function removeRule(bikeId: string, type: ServiceType): Promise<void> {
  const b = read();
  write({ ...b, rules: b.rules.filter((x) => !(x.bikeId === bikeId && x.type === type)) });
}

export async function addFill(input: Omit<FuelFill, 'id'>): Promise<FuelFill> {
  const f: FuelFill = { ...input, id: newId() };
  const b = read();
  write({ ...b, fills: [...b.fills, f] });
  return f;
}

export async function deleteFill(id: string): Promise<void> {
  const b = read();
  write({ ...b, fills: b.fills.filter((f) => f.id !== id) });
}

/** "Delete my data" on a shared phone. */
export function deleteAllMaintenance(): void {
  write({ ...EMPTY });
}
