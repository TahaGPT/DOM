/**
 * Starting intervals for each service type (F6.3). These are COMMON GUIDANCE, not any maker's manual: the app shows
 * them with that label and the rider edits them. Never present a generic interval as official.
 */
export type ServiceType = 'oil' | 'oilFilter' | 'airFilter' | 'chain' | 'brakes' | 'tyres' | 'battery' | 'service' | 'other';
export const SERVICE_TYPES: ServiceType[] = ['oil', 'oilFilter', 'airFilter', 'chain', 'brakes', 'tyres', 'battery', 'service', 'other'];

export type Interval = { intervalKm: number | null; intervalDays: number | null };
export type BikeClass = 'small' | 'mid' | 'large' | 'ev';

/** 125 cc commuters, 150-400 cc, bigger bikes; EVs have no oil, filters or chain servicing in the usual sense. */
export function bikeClass(engineCc: number | null | undefined, fuelType: 'petrol' | 'ev' | string): BikeClass {
  if (fuelType === 'ev') return 'ev';
  if (engineCc == null || engineCc <= 150) return 'small';
  return engineCc <= 400 ? 'mid' : 'large';
}

const T: Record<Exclude<BikeClass, 'ev'>, Partial<Record<ServiceType, Interval>>> = {
  small: {
    oil: { intervalKm: 1000, intervalDays: 90 }, oilFilter: { intervalKm: 4000, intervalDays: 365 }, airFilter: { intervalKm: 4000, intervalDays: 180 },
    chain: { intervalKm: 500, intervalDays: 30 }, brakes: { intervalKm: 5000, intervalDays: 180 }, tyres: { intervalKm: 15000, intervalDays: 1095 },
    battery: { intervalKm: null, intervalDays: 730 }, service: { intervalKm: 3000, intervalDays: 180 },
  },
  mid: {
    oil: { intervalKm: 3000, intervalDays: 180 }, oilFilter: { intervalKm: 6000, intervalDays: 365 }, airFilter: { intervalKm: 8000, intervalDays: 365 },
    chain: { intervalKm: 800, intervalDays: 45 }, brakes: { intervalKm: 8000, intervalDays: 365 }, tyres: { intervalKm: 20000, intervalDays: 1095 },
    battery: { intervalKm: null, intervalDays: 1095 }, service: { intervalKm: 6000, intervalDays: 365 },
  },
  large: {
    oil: { intervalKm: 5000, intervalDays: 365 }, oilFilter: { intervalKm: 10000, intervalDays: 365 }, airFilter: { intervalKm: 12000, intervalDays: 365 },
    chain: { intervalKm: 1000, intervalDays: 60 }, brakes: { intervalKm: 10000, intervalDays: 365 }, tyres: { intervalKm: 25000, intervalDays: 1095 },
    battery: { intervalKm: null, intervalDays: 1095 }, service: { intervalKm: 10000, intervalDays: 365 },
  },
};
const EV: Partial<Record<ServiceType, Interval>> = {
  brakes: { intervalKm: 10000, intervalDays: 365 }, tyres: { intervalKm: 20000, intervalDays: 1095 },
  battery: { intervalKm: null, intervalDays: 730 }, service: { intervalKm: 8000, intervalDays: 365 },
};

/** The starting interval for a type, or null when it does not apply to this bike (or there is none: "Other"). */
export function defaultInterval(cls: BikeClass, type: ServiceType): Interval | null {
  return (cls === 'ev' ? EV : T[cls])[type] ?? null;
}
