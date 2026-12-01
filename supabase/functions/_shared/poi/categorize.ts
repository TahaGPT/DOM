// F5.1 — map OpenStreetMap tags to DOM categories (pure; used by the import script and its tests).
export type PoiCategory = 'fuel' | 'ev' | 'mechanic' | 'tyre' | 'hospital' | 'police';
export type Tags = Record<string, string | undefined>;

const TYRE_WORDS = /\b(puncture|punctures|tyre|tyres|tire|tires)\b|پنکچر|ٹائر/i;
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
  // roadside puncture shops are often only named, not tagged
  if (TYRE_WORDS.test(tags.name ?? '') && !tags.amenity) return 'tyre';
  // auto workshops are listed as mechanics but labelled as such (see placeNote), because not all of them repair bikes
  if (tags.craft === 'mechanic' || tags.shop === 'car_repair') return 'mechanic';
  return null;
}

/** Shown on the card when a "mechanic" is a general auto workshop and not known to repair motorcycles. */
export const AUTO_WORKSHOP_NOTE = 'Auto workshop: may also repair bikes';
/** Clinics are listed with hospitals, but must not look like one. */
export const CLINIC_NOTE = 'Clinic: may not treat emergencies';
export function placeNote(tags: Tags): string | null {
  if (tags.amenity === 'clinic') return CLINIC_NOTE;
  const generic = tags.craft === 'mechanic' || tags.shop === 'car_repair';
  const bikeKnown = tags.shop === 'motorcycle_repair' || tags.shop === 'motorcycle' || BIKE_WORDS.test(tags.name ?? '');
  return generic && !bikeKnown ? AUTO_WORKSHOP_NOTE : null;
}

/** Only when the map SAYS there is an emergency department. A missing tag is unknown, never "yes": a crashed rider may rely on it. */
export const isEmergency = (tags: Tags): boolean => tags.amenity === 'hospital' && tags.emergency === 'yes';
