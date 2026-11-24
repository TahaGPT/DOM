/**
 * DOM colour tokens — dark (default) and Sun (high-contrast light, for direct sunlight).
 *
 * Semantic rules (enforced by review + tests, see docs/HCI_GUIDE.md):
 *   brand   (orange) → brand + PRIMARY actions only. Text on it is `onBrand` (black in dark theme). Never white-on-#FC6B05.
 *   sos     (red)    → emergency only, ALWAYS with the "SOS" label + octagon shape (orange/red confusable for protanopes).
 *   caution (yellow) → gap alerts, hazards, warnings — always with an icon. Never reuse brand orange for caution.
 *   ok      (green)  → safe / synced / sharing off.
 *   info    (blue)   → neutral information.
 *   border           → DECORATIVE dividers only (low contrast). Meaningful outlines (inputs, chips) use `borderStrong` (≥ 3:1).
 *
 * Brand orange #FC6B05 is measured from the logo (assets/brand/brand.json, F0.1). Every colour pair the UI is
 * allowed to use is declared in pairs.ts and contrast-tested in both themes.
 */

export type ColorValue = `#${string}` | `rgba(${string})`;

const dark = {
  // surfaces (true black for OLED battery on long rides)
  bg: '#000000',
  surface: '#0F0F10',
  surface2: '#17171A',
  surface3: '#222226',
  scrim: 'rgba(0,0,0,0.64)',

  // lines
  border: '#2C2C31',        // decorative dividers only
  borderStrong: '#6E6E77',  // inputs, chip outlines, meaningful boundaries (≥ 3:1 on every surface)
  focus: '#FFFFFF',         // focus ring (2 px) — paired with a 2 px brand offset ring

  // text
  text1: '#FFFFFF',
  text2: '#B3B3BA',
  text3: '#8A8A93',

  // brand
  brand: '#FC6B05',
  brandPressed: '#E05A00',
  onBrand: '#000000',
  brandTint: 'rgba(252,107,5,0.14)',

  // semantic status
  sos: '#D70015',
  onSos: '#FFFFFF',
  caution: '#FFD60A',
  onCaution: '#000000',
  ok: '#30D158',
  onOk: '#000000',
  info: '#64D2FF',
  onInfo: '#000000',

  // map (MapLibre style; see map/style.ts)
  map: {
    land: '#0B0B0C',
    water: '#101418',
    park: '#0E120F',
    building: '#141417',
    roadMinor: '#26262B',
    roadMid: '#303036',
    roadMajor: '#3A3A40',
    roadMotorway: '#4A4A52',
    boundary: '#3A3A40',
    label: '#8A8A93',
    labelHalo: '#0B0B0C',
  },
} as const satisfies ThemeColorsShape;

const sun = {
  bg: '#FFFFFF',
  surface: '#F4F4F5',
  surface2: '#E9E9EC',
  surface3: '#DADADF',
  scrim: 'rgba(0,0,0,0.48)',

  border: '#D4D4DA',
  borderStrong: '#76767F',
  focus: '#000000',

  text1: '#000000',
  text2: '#3A3A40',
  text3: '#5A5A62',

  // darker orange so white text and orange-on-light both pass AA in sunlight
  brand: '#B34700',
  brandPressed: '#9A3D00',
  onBrand: '#FFFFFF',
  brandTint: 'rgba(179,71,0,0.12)',

  sos: '#B00012',
  onSos: '#FFFFFF',
  caution: '#806500',       // #8A6D00 measured 4.48:1 on surface (fails AA) → darkened
  onCaution: '#FFFFFF',
  ok: '#1B7F3A',
  onOk: '#FFFFFF',
  info: '#0A6C99',
  onInfo: '#FFFFFF',

  map: {
    land: '#EDEDEF',
    water: '#C9D3DC',
    park: '#DDE5DA',
    building: '#E2E2E6',
    roadMinor: '#FAFAFB',
    roadMid: '#FFFFFF',
    roadMajor: '#FFFFFF',
    roadMotorway: '#D6D6DC',
    boundary: '#9A9AA2',
    label: '#4A4A52',
    labelHalo: '#EDEDEF',
  },
} as const satisfies ThemeColorsShape;

/** Structural type both themes must satisfy (same keys, colour strings). */
export type ThemeColorsShape = {
  bg: ColorValue; surface: ColorValue; surface2: ColorValue; surface3: ColorValue; scrim: ColorValue;
  border: ColorValue; borderStrong: ColorValue; focus: ColorValue;
  text1: ColorValue; text2: ColorValue; text3: ColorValue;
  brand: ColorValue; brandPressed: ColorValue; onBrand: ColorValue; brandTint: ColorValue;
  sos: ColorValue; onSos: ColorValue; caution: ColorValue; onCaution: ColorValue;
  ok: ColorValue; onOk: ColorValue; info: ColorValue; onInfo: ColorValue;
  map: {
    land: ColorValue; water: ColorValue; park: ColorValue; building: ColorValue;
    roadMinor: ColorValue; roadMid: ColorValue; roadMajor: ColorValue; roadMotorway: ColorValue;
    boundary: ColorValue; label: ColorValue; labelHalo: ColorValue;
  };
};

export type ThemeName = 'dark' | 'sun';
export type ThemeColors = ThemeColorsShape;
/** Top-level (non-map) colour token names, e.g. 'brand', 'text1'. */
export type ColorToken = Exclude<keyof ThemeColorsShape, 'map'>;
export type MapColorToken = keyof ThemeColorsShape['map'];

export const colors: Record<ThemeName, ThemeColors> = { dark, sun };

/** The brand orange measured from the logo (F0.1). Kept separately so tests can tie tokens to brand.json. */
export const BRAND_ORANGE_MEASURED = '#FC6B05';
