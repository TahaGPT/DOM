/**
 * Which map the rider sees: road (the dark DOM-style street map) or satellite (imagery with road and place labels).
 * Both come from MapTiler and need the map key; without a key only the plain OpenStreetMap road fallback exists.
 */
import { kv } from '@/lib/kv';

export type BaseMap = 'road' | 'satellite';
const PREF_KEY = 'map.base';

/** MapTiler style ids: "streets-v2-dark" and "hybrid" (satellite imagery + labels). */
export const MAPTILER_STYLE: Record<BaseMap, string> = { road: 'streets-v2-dark', satellite: 'hybrid' };

const OSM_FALLBACK = JSON.stringify({
  version: 8,
  sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap contributors' } },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
});

/** The satellite view needs the key: there is no keyless satellite source we are allowed to use. */
export const satelliteAvailable = (key: string): boolean => key.trim().length > 0;

export function styleUrl(key: string, base: BaseMap = 'road'): string {
  if (!key.trim()) return OSM_FALLBACK;
  return `https://api.maptiler.com/maps/${MAPTILER_STYLE[satelliteAvailable(key) ? base : 'road']}/style.json?key=${encodeURIComponent(key)}`;
}

export const getBaseMap = (): BaseMap => (kv.get(PREF_KEY) === 'satellite' ? 'satellite' : 'road');
export const setBaseMap = (b: BaseMap): void => kv.set(PREF_KEY, b);
