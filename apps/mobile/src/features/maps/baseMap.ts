/**
 * Map base modes: Standard (dark vector/CARTO street map), Satellite (aerial imagery), and Hybrid (imagery + labels).
 * All three modes work with MapTiler when a key is present AND fall back to public keyless tile sources (CARTO Dark Matter,
 * Esri World Imagery, OSM) so every map mode is unlocked and functional out of the box.
 */
import type { ThemeName } from '@dom/tokens';
import { kv } from '@/lib/kv';

export type BaseMap = 'road' | 'satellite' | 'hybrid';
const PREF_KEY = 'map.base';
const PITCH_KEY = 'map.pitch3d';

/** MapTiler style ids for keyed builds. */
export const MAPTILER_STYLE: Record<BaseMap, string> = {
  road: 'streets-v2-dark',
  satellite: 'satellite',
  hybrid: 'hybrid',
};

function keylessStyle(base: BaseMap, theme: ThemeName): string {
  if (base === 'satellite') {
    return JSON.stringify({
      version: 8,
      sources: {
        sat: {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          attribution: '© Esri World Imagery',
        },
      },
      layers: [{ id: 'sat', type: 'raster', source: 'sat' }],
    });
  }
  if (base === 'hybrid') {
    return JSON.stringify({
      version: 8,
      sources: {
        sat: {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          attribution: '© Esri World Imagery',
        },
        labels: {
          type: 'raster',
          tiles: ['https://basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: '© OpenStreetMap contributors · CARTO',
        },
      },
      layers: [
        { id: 'sat', type: 'raster', source: 'sat' },
        { id: 'labels', type: 'raster', source: 'labels', paint: { 'raster-opacity': 0.92 } },
      ],
    });
  }
  if (theme === 'sun') {
    return JSON.stringify({
      version: 8,
      sources: {
        osm: {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: '© OpenStreetMap contributors',
        },
      },
      layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
    });
  }
  return JSON.stringify({
    version: 8,
    sources: {
      dark: {
        type: 'raster',
        tiles: ['https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'],
        tileSize: 256,
        attribution: '© OpenStreetMap contributors · CARTO',
      },
    },
    layers: [{ id: 'dark', type: 'raster', source: 'dark' }],
  });
}

/** Standard, Satellite, and Hybrid modes are all unlocked (MapTiler when keyed, open tiles otherwise). */
export const satelliteAvailable = (_key: string): boolean => true;

export function styleUrl(key: string, base: BaseMap = 'road', theme: ThemeName = 'dark'): string {
  const trimmed = key.trim();
  if (!trimmed) return keylessStyle(base, theme);
  const id = base === 'road' && theme === 'sun' ? 'streets-v2' : MAPTILER_STYLE[base];
  return `https://api.maptiler.com/maps/${id}/style.json?key=${encodeURIComponent(trimmed)}`;
}

export const getBaseMap = (): BaseMap => {
  const v = kv.get(PREF_KEY);
  return v === 'satellite' || v === 'hybrid' ? v : 'road';
};
export const setBaseMap = (b: BaseMap): void => kv.set(PREF_KEY, b);

export const getMapPitch3d = (): boolean => kv.get(PITCH_KEY) === '1';
export const setMapPitch3d = (on: boolean): void => kv.set(PITCH_KEY, on ? '1' : '0');
