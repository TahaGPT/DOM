/**
 * DOM MapLibre styles, generated from the colour tokens so the map always matches the app theme.
 *
 * Source: OpenMapTiles-schema vector tiles (MapTiler to start; self-hosted Protomaps/OpenMapTiles later —
 * see docs/ARCHITECTURE.md). `{MAPTILER_KEY}` is a placeholder the app substitutes at runtime from
 * EXPO_PUBLIC_MAPTILER_KEY; keys are never committed.
 *
 * Design rules (F0.2 §5): dark land, muted roads, readable labels (≥ 4.5:1, tested), NO POI layer — DOM draws its
 * own markers (fuel, mechanic, hospital…) so third-party POIs never compete for attention. The ride route is added
 * at runtime with `routeLayers()` — an orange line over a soft orange glow.
 */
import { colors, type ThemeName } from '../colors.ts';
import { parseColor } from '../contrast.ts';

export const MAP_SOURCE_ID = 'openmaptiles';
export const ROUTE_SOURCE_ID = 'dom-route';
export const DEFAULT_TILES_URL = 'https://api.maptiler.com/tiles/v3/tiles.json?key={MAPTILER_KEY}';
export const DEFAULT_GLYPHS_URL = 'https://api.maptiler.com/fonts/{fontstack}/{range}.pbf?key={MAPTILER_KEY}';
const FONT = ['Noto Sans Regular'];
const FONT_BOLD = ['Noto Sans Bold'];

type Layer = Record<string, unknown> & { id: string; type: string };

const classIn = (...classes: string[]) => ['match', ['get', 'class'], classes, true, false];
/** line width that grows with zoom: [[zoom, px], …] */
const widthByZoom = (stops: Array<[number, number]>) => ['interpolate', ['exponential', 1.4], ['zoom'], ...stops.flat()];

export function mapStyle(theme: ThemeName, opts: { tilesUrl?: string; glyphsUrl?: string } = {}) {
  const m = colors[theme].map;
  const name = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
  const layers: Layer[] = [
    { id: 'land', type: 'background', paint: { 'background-color': m.land } },
    {
      id: 'landcover-green', type: 'fill', source: MAP_SOURCE_ID, 'source-layer': 'landcover',
      filter: classIn('wood', 'grass', 'farmland'), paint: { 'fill-color': m.park, 'fill-opacity': 0.6 },
    },
    { id: 'park', type: 'fill', source: MAP_SOURCE_ID, 'source-layer': 'park', paint: { 'fill-color': m.park } },
    { id: 'water', type: 'fill', source: MAP_SOURCE_ID, 'source-layer': 'water', paint: { 'fill-color': m.water } },
    {
      id: 'waterway', type: 'line', source: MAP_SOURCE_ID, 'source-layer': 'waterway',
      paint: { 'line-color': m.water, 'line-width': widthByZoom([[8, 0.5], [14, 2]]) },
    },
    {
      id: 'building', type: 'fill', source: MAP_SOURCE_ID, 'source-layer': 'building', minzoom: 14,
      paint: { 'fill-color': m.building, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] },
    },
    {
      id: 'boundary', type: 'line', source: MAP_SOURCE_ID, 'source-layer': 'boundary',
      filter: ['<=', ['get', 'admin_level'], 4],
      paint: { 'line-color': m.boundary, 'line-width': 1, 'line-dasharray': [3, 2] },
    },
    {
      id: 'road-minor', type: 'line', source: MAP_SOURCE_ID, 'source-layer': 'transportation', minzoom: 12,
      filter: classIn('minor', 'service', 'track'),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': m.roadMinor, 'line-width': widthByZoom([[12, 0.5], [18, 10]]) },
    },
    {
      id: 'road-mid', type: 'line', source: MAP_SOURCE_ID, 'source-layer': 'transportation', minzoom: 9,
      filter: classIn('secondary', 'tertiary'),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': m.roadMid, 'line-width': widthByZoom([[9, 0.5], [18, 14]]) },
    },
    {
      id: 'road-major', type: 'line', source: MAP_SOURCE_ID, 'source-layer': 'transportation', minzoom: 6,
      filter: classIn('primary', 'trunk'),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': m.roadMajor, 'line-width': widthByZoom([[6, 0.6], [18, 18]]) },
    },
    {
      id: 'road-motorway', type: 'line', source: MAP_SOURCE_ID, 'source-layer': 'transportation', minzoom: 5,
      filter: classIn('motorway'),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': m.roadMotorway, 'line-width': widthByZoom([[5, 0.8], [18, 22]]) },
    },
    {
      id: 'road-label', type: 'symbol', source: MAP_SOURCE_ID, 'source-layer': 'transportation_name', minzoom: 13,
      layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': FONT, 'text-size': 12 },
      paint: { 'text-color': m.label, 'text-halo-color': m.labelHalo, 'text-halo-width': 1.5 },
    },
    {
      id: 'place-village', type: 'symbol', source: MAP_SOURCE_ID, 'source-layer': 'place', minzoom: 11,
      filter: classIn('village', 'suburb', 'neighbourhood'),
      layout: { 'text-field': name, 'text-font': FONT, 'text-size': 12 },
      paint: { 'text-color': m.label, 'text-halo-color': m.labelHalo, 'text-halo-width': 1.5 },
    },
    {
      id: 'place-town', type: 'symbol', source: MAP_SOURCE_ID, 'source-layer': 'place', minzoom: 8,
      filter: classIn('town'),
      layout: { 'text-field': name, 'text-font': FONT, 'text-size': 14 },
      paint: { 'text-color': m.label, 'text-halo-color': m.labelHalo, 'text-halo-width': 1.5 },
    },
    {
      id: 'place-city', type: 'symbol', source: MAP_SOURCE_ID, 'source-layer': 'place', minzoom: 4,
      filter: classIn('city'),
      layout: { 'text-field': name, 'text-font': FONT_BOLD, 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 12, 10, 18] },
      paint: { 'text-color': m.label, 'text-halo-color': m.labelHalo, 'text-halo-width': 2 },
    },
  ];

  return {
    version: 8,
    name: `DOM ${theme === 'dark' ? 'Dark' : 'Sun'}`,
    metadata: { 'dom:generatedBy': 'packages/tokens/src/map/style.ts', 'dom:theme': theme },
    sources: { [MAP_SOURCE_ID]: { type: 'vector', url: opts.tilesUrl ?? DEFAULT_TILES_URL } },
    glyphs: opts.glyphsUrl ?? DEFAULT_GLYPHS_URL,
    layers,
  };
}

/**
 * Route layers the app adds on top of the base style once it has a route GeoJSON:
 *   map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data }); routeLayers(theme).forEach(l => map.addLayer(l))
 * Glow (18 px, blurred, translucent) underneath a 6 px solid brand line.
 */
export function routeLayers(theme: ThemeName) {
  // route uses the INK shade: the bright fill orange is < 3:1 on the light Sun map
  const brand = colors[theme].brandInk;
  const { r, g, b } = parseColor(brand);
  return [
    {
      id: 'dom-route-glow', type: 'line', source: ROUTE_SOURCE_ID,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': `rgba(${r},${g},${b},${theme === 'dark' ? 0.35 : 0.25})`, 'line-width': 18, 'line-blur': 12 },
    },
    {
      id: 'dom-route-line', type: 'line', source: ROUTE_SOURCE_ID,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': brand, 'line-width': 6 },
    },
  ] as const;
}
