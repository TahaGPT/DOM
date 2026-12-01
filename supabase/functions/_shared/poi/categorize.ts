// F5.1 — map OpenStreetMap tags to DOM categories (pure; used by the import script and its tests).
export type PoiCategory = 'fuel' | 'ev' | 'mechanic' | 'tyre' | 'hospital' | 'police';
export type Tags = Record<string, string | undefined>;

const BIKE_WORDS = /\b(bike|bikes|motor|motors|motorcycle|motorcycles|moto|honda|yamaha|suzuki)\b/i;

/** Returns the DOM category for a set of OSM tags, or null when it is not a place riders look for. */
export function categorize(tags: Tags): PoiCategory | null {
  if (tags.amenity === 'fuel') return 'fuel';
  if (tags.amenity === 'charging_station') return tags.motorcycle === 'no' ? null : 'ev';
  if (tags.amenity === 'hospital') return 'hospital';
  if (tags.amenity === 'clinic') return 'hospital';
  if (tags.amenity === 'police') return 'police';
  if (tags.shop === 'tyres' || tags['service:vehicle:tyres'] === 'yes') return 'tyre';
  if (tags.shop === 'motorcycle_repair') return 'mechanic';
  if (tags.shop === 'motorcycle' && tags['service:vehicle:repair'] === 'yes') return 'mechanic';
  if (tags.craft === 'mechanic' || tags.shop === 'car_repair') return BIKE_WORDS.test(tags.name ?? '') ? 'mechanic' : null;
  return null;
}

/** Hospitals with an emergency department are ranked first by the database. Plain clinics are not. */
export const isEmergency = (tags: Tags): boolean => tags.amenity === 'hospital' && tags.emergency !== 'no';
