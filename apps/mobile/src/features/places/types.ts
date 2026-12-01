export type PlaceCategory = 'fuel' | 'mechanic' | 'tyre' | 'ev' | 'hospital';
export const PLACE_CATEGORIES: PlaceCategory[] = ['fuel', 'mechanic', 'tyre', 'ev', 'hospital'];

export type PlaceSource = 'osm' | 'fsq' | 'community' | 'partner' | 'seed';

export type Place = {
  id: string;
  name: string;
  category: PlaceCategory;
  /** straight-line distance from the rider; null on the detail screen */
  distanceM: number | null;
  bearingDeg: number | null;
  lat: number;
  lng: number;
  phone: string | null;
  address: string | null;
  openingHours: string | null;
  source: PlaceSource;
  verifiedAt: string;
  partnerTier: string | null;
  emergency: boolean;
};

export const RADII_KM = [5, 10, 25] as const;
export type RadiusKm = (typeof RADII_KM)[number];
