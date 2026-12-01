import { getSupabase } from '@/lib/supabase';
import type { ServiceType } from '@dom/engine/maintenance';

export type ServiceRecord = { id: string; bikeId: string; type: ServiceType; doneOn: string; odometerKm: number; costPkr: number | null; workshop: string | null; note: string | null };
export type ReminderRule = { id: string; bikeId: string; type: ServiceType; intervalKm: number | null; intervalDays: number | null; baseKm: number; baseDate: string };
export type FuelFill = { id: string; bikeId: string; filledOn: string; litres: number; costPkr: number | null; odometerKm: number; fullTank: boolean };

type R = Record<string, unknown>;
const rec = (r: R): ServiceRecord => ({ id: r.id as string, bikeId: r.bike_id as string, type: r.type as ServiceType, doneOn: r.done_on as string, odometerKm: Number(r.odometer_km), costPkr: (r.cost_pkr as number) ?? null, workshop: (r.workshop as string) ?? null, note: (r.note as string) ?? null });
const rule = (r: R): ReminderRule => ({ id: r.id as string, bikeId: r.bike_id as string, type: r.type as ServiceType, intervalKm: (r.interval_km as number) ?? null, intervalDays: (r.interval_days as number) ?? null, baseKm: Number(r.base_km), baseDate: r.base_date as string });
const fill = (r: R): FuelFill => ({ id: r.id as string, bikeId: r.bike_id as string, filledOn: r.filled_on as string, litres: Number(r.litres), costPkr: (r.cost_pkr as number) ?? null, odometerKm: Number(r.odometer_km), fullTank: r.full_tank as boolean });

const uid = async (): Promise<string> => {
  const { data } = await getSupabase().auth.getUser();
  if (!data.user) throw new Error('Not signed in');
  return data.user.id;
};
const ok = <T,>(res: { data: T | null; error: { message: string } | null }): T => {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
};

export async function fetchMaintenance(bikeId: string): Promise<{ records: ServiceRecord[]; rules: ReminderRule[]; fills: FuelFill[] }> {
  const sb = getSupabase();
  const [r, m, f] = await Promise.all([
    sb.from('maintenance_records').select('*').eq('bike_id', bikeId).order('done_on', { ascending: false }).order('created_at', { ascending: false }),
    sb.from('maintenance_reminders').select('*').eq('bike_id', bikeId),
    sb.from('fuel_logs').select('*').eq('bike_id', bikeId).order('odometer_km', { ascending: false }),
  ]);
  return { records: (ok(r) as R[]).map(rec), rules: (ok(m) as R[]).map(rule), fills: (ok(f) as R[]).map(fill) };
}

export async function addRecord(input: Omit<ServiceRecord, 'id'>): Promise<ServiceRecord> {
  const row = { user_id: await uid(), bike_id: input.bikeId, type: input.type, done_on: input.doneOn, odometer_km: input.odometerKm, cost_pkr: input.costPkr, workshop: input.workshop || null, note: input.note || null };
  return rec(ok(await getSupabase().from('maintenance_records').insert(row).select().single()) as R);
}

export async function deleteRecord(id: string): Promise<void> {
  ok(await getSupabase().from('maintenance_records').delete().eq('id', id));
}

/** Delete can be undone: the same row (same id) is put back. */
export async function restoreRecord(r: ServiceRecord): Promise<void> {
  await addRecordWithId(r);
}
async function addRecordWithId(r: ServiceRecord): Promise<void> {
  ok(await getSupabase().from('maintenance_records').insert({ id: r.id, user_id: await uid(), bike_id: r.bikeId, type: r.type, done_on: r.doneOn, odometer_km: r.odometerKm, cost_pkr: r.costPkr, workshop: r.workshop, note: r.note }));
}

export async function saveRule(r: { bikeId: string; type: ServiceType; intervalKm: number | null; intervalDays: number | null; baseKm: number; baseDate: string }): Promise<ReminderRule> {
  const row = { user_id: await uid(), bike_id: r.bikeId, type: r.type, interval_km: r.intervalKm, interval_days: r.intervalDays, base_km: r.baseKm, base_date: r.baseDate };
  return rule(ok(await getSupabase().from('maintenance_reminders').upsert(row, { onConflict: 'bike_id,type' }).select().single()) as R);
}

export async function removeRule(bikeId: string, type: ServiceType): Promise<void> {
  ok(await getSupabase().from('maintenance_reminders').delete().eq('bike_id', bikeId).eq('type', type));
}

export async function addFill(input: Omit<FuelFill, 'id'>): Promise<FuelFill> {
  const row = { user_id: await uid(), bike_id: input.bikeId, filled_on: input.filledOn, litres: input.litres, cost_pkr: input.costPkr, odometer_km: input.odometerKm, full_tank: input.fullTank };
  return fill(ok(await getSupabase().from('fuel_logs').insert(row).select().single()) as R);
}

export async function deleteFill(id: string): Promise<void> {
  ok(await getSupabase().from('fuel_logs').delete().eq('id', id));
}
