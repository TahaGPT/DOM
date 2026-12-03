import {
  getBaseMap,
  getMapPitch3d,
  MAPTILER_STYLE,
  satelliteAvailable,
  setBaseMap,
  setMapPitch3d,
  styleUrl,
} from '../baseMap';

const mockMem = new Map<string, string>();
jest.mock('@/lib/kv', () => ({
  kv: {
    get: (k: string) => mockMem.get(k) ?? null,
    set: (k: string, v: string) => void mockMem.set(k, v),
  },
}));

describe('styleUrl', () => {
  it('with a key: resolves Standard (road), Satellite, and Hybrid to MapTiler styles', () => {
    expect(styleUrl('abc')).toBe('https://api.maptiler.com/maps/streets-v2-dark/style.json?key=abc');
    expect(styleUrl('abc', 'road')).toBe('https://api.maptiler.com/maps/streets-v2-dark/style.json?key=abc');
    expect(styleUrl('abc', 'road', 'sun')).toBe('https://api.maptiler.com/maps/streets-v2/style.json?key=abc');
    expect(styleUrl('abc', 'satellite')).toBe('https://api.maptiler.com/maps/satellite/style.json?key=abc');
    expect(styleUrl('abc', 'hybrid')).toBe('https://api.maptiler.com/maps/hybrid/style.json?key=abc');
  });

  it('the key is encoded into the address, never concatenated raw', () => {
    expect(styleUrl('a b&c', 'road')).toContain('key=a%20b%26c');
  });

  it('without a key: Standard, Satellite, and Hybrid all unlock and return valid inline raster styles', () => {
    const darkRoad = styleUrl('', 'road', 'dark');
    const sunRoad = styleUrl('', 'road', 'sun');
    const sat = styleUrl('', 'satellite');
    const hyb = styleUrl('', 'hybrid');

    expect(darkRoad.startsWith('{')).toBe(true);
    expect(darkRoad).toContain('cartocdn.com/dark_all');
    expect(sunRoad).toContain('tile.openstreetmap.org');
    expect(sat).toContain('World_Imagery');
    expect(hyb).toContain('World_Imagery');
    expect(hyb).toContain('dark_only_labels');
  });

  it('style ids', () => {
    expect(MAPTILER_STYLE).toEqual({
      road: 'streets-v2-dark',
      satellite: 'satellite',
      hybrid: 'hybrid',
    });
  });
});

describe('unlocked map modes and persisted preferences', () => {
  beforeEach(() => mockMem.clear());

  it('standard, satellite, and hybrid are always available', () => {
    expect(satelliteAvailable('')).toBe(true);
    expect(satelliteAvailable('k')).toBe(true);
  });

  it('defaults to road, remembers satellite and hybrid, and goes back', () => {
    expect(getBaseMap()).toBe('road');
    setBaseMap('satellite');
    expect(getBaseMap()).toBe('satellite');
    setBaseMap('hybrid');
    expect(getBaseMap()).toBe('hybrid');
    setBaseMap('road');
    expect(getBaseMap()).toBe('road');
  });

  it('anything unexpected in storage reads as road', () => {
    mockMem.set('map.base', 'hologram');
    expect(getBaseMap()).toBe('road');
  });

  it('remembers 3D pitch preference', () => {
    expect(getMapPitch3d()).toBe(false);
    setMapPitch3d(true);
    expect(getMapPitch3d()).toBe(true);
    setMapPitch3d(false);
    expect(getMapPitch3d()).toBe(false);
  });
});
