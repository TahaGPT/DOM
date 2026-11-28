/**
 * Motorway polygon lookup (F3.4):
 * Uses ray-casting point-in-polygon against `assets/geo/pk-motorways.geojson`
 * so riders on Pakistan motorways (M-1, M-2, M-3, M-4, M-5, M-9) resolve to 130.
 */
import motorwaysGeoJson from './pk-motorways.json';

type Ring = number[][];
type Feature = {
  properties: { name: string; label: string };
  geometry: { type: 'Polygon'; coordinates: Ring[] };
};

const FEATURES = (motorwaysGeoJson as { features: Feature[] }).features;

function pointInRing(lat: number, lng: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i]![0]!;
    const yi = ring[i]![1]!;
    const xj = ring[j]![0]!;
    const yj = ring[j]![1]!;
    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export type MotorwayMatch = {
  onMotorway: boolean;
  name: string | null;
};

export function checkMotorway(lat: number | null, lng: number | null): MotorwayMatch {
  if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { onMotorway: false, name: null };
  }
  for (const feat of FEATURES) {
    const outerRing = feat.geometry.coordinates[0];
    if (outerRing && pointInRing(lat, lng, outerRing)) {
      return { onMotorway: true, name: feat.properties.name };
    }
  }
  return { onMotorway: false, name: null };
}

