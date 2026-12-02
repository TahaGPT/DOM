/**
 * How far the bike can go on a tank (F7.6). Always keeps a 20% margin, and says where the number came from, so the rider can
 * correct it: a typical figure for the bike's size is a guess, the garage's own range or tank is better, a fuel log is best.
 */
export const SAFETY_MARGIN = 0.2;

export type RangeSource = 'bike-range' | 'fuel-log' | 'tank-default' | 'default';
export type RangeInfo = { fullKm: number; usableKm: number; source: RangeSource; kmPerL: number | null };

export type RangeBike = { fuelType: 'petrol' | 'ev' | string; tankLitres: number | null; rangeKm: number | null; engineCc: number | null };

/** Typical figures by engine size, only used when the rider has not entered their own. */
export function typicalTankL(cc: number | null): number {
  if (cc == null || cc <= 80) return 8;
  if (cc <= 125) return 10;
  if (cc <= 150) return 12;
  return 14;
}
export function typicalKmPerL(cc: number | null): number {
  if (cc == null || cc <= 80) return 55;
  if (cc <= 125) return 42;
  if (cc <= 150) return 38;
  return 30;
}
export const TYPICAL_EV_RANGE_KM = 70;

/** `kmPerLitre` is the rider's own figure from their fuel log (or null). */
export function rangeFor(bike: RangeBike, kmPerLitre: number | null): RangeInfo {
  const usable = (full: number) => Math.round(full * (1 - SAFETY_MARGIN));
  if (bike.fuelType === 'ev') {
    const full = bike.rangeKm && bike.rangeKm > 0 ? bike.rangeKm : TYPICAL_EV_RANGE_KM;
    return { fullKm: full, usableKm: usable(full), source: bike.rangeKm && bike.rangeKm > 0 ? 'bike-range' : 'default', kmPerL: null };
  }
  if (bike.rangeKm && bike.rangeKm > 0) return { fullKm: bike.rangeKm, usableKm: usable(bike.rangeKm), source: 'bike-range', kmPerL: kmPerLitre };
  const tank = bike.tankLitres && bike.tankLitres > 0 ? bike.tankLitres : typicalTankL(bike.engineCc);
  const own = kmPerLitre && kmPerLitre > 0 ? kmPerLitre : null;
  const kmPerL = own ?? typicalKmPerL(bike.engineCc);
  const full = Math.round(tank * kmPerL);
  return { fullKm: full, usableKm: usable(full), source: own ? 'fuel-log' : bike.tankLitres ? 'tank-default' : 'default', kmPerL };
}
