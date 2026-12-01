/** What the assistant may SUGGEST, done only after the rider confirms (F6.4). */
import { bikeClass, defaultInterval, type ServiceType } from '@dom/engine/maintenance';
import { isoDay } from '@/features/documents/expiry';
import { saveRule } from '@/features/maintenance/api';
import type { ReminderType } from './types';

export const suggestedType = (r: ReminderType): ServiceType | null => (r === 'none' || r === 'other' ? null : (r as ServiceType));

/** Creates the maintenance reminder with the labelled default interval. Returns false when there is no default for that type. */
export async function addSuggestedReminder(bike: { id: string; engineCc: number | null; fuelType: string; odometerKm: number }, type: ServiceType, countedKm: number): Promise<boolean> {
  const d = defaultInterval(bikeClass(bike.engineCc, bike.fuelType), type);
  if (!d) return false;
  await saveRule({ bikeId: bike.id, type, intervalKm: d.intervalKm, intervalDays: d.intervalDays, baseKm: countedKm, baseDate: isoDay(new Date()) });
  return true;
}
