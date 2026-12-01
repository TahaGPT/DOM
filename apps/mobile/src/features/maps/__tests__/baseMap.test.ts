import { getBaseMap, MAPTILER_STYLE, satelliteAvailable, setBaseMap, styleUrl } from '../baseMap';

const mockMem = new Map<string, string>();
jest.mock('@/lib/kv', () => ({ kv: { get: (k: string) => mockMem.get(k) ?? null, set: (k: string, v: string) => void mockMem.set(k, v) } }));

describe('styleUrl', () => {
  it('with a key: road is the dark street style, satellite is imagery with labels', () => {
    expect(styleUrl('abc')).toBe('https://api.maptiler.com/maps/streets-v2-dark/style.json?key=abc');
    expect(styleUrl('abc', 'road')).toBe('https://api.maptiler.com/maps/streets-v2-dark/style.json?key=abc');
    expect(styleUrl('abc', 'satellite')).toBe('https://api.maptiler.com/maps/hybrid/style.json?key=abc');
  });
  it('the key is encoded into the address, never concatenated raw', () => expect(styleUrl('a b&c', 'road')).toContain('key=a%20b%26c'));
  it('no key: plain OpenStreetMap road map, and satellite quietly falls back to it (there is no keyless satellite)', () => {
    expect(styleUrl('', 'road').startsWith('{')).toBe(true);
    expect(styleUrl('  ', 'satellite')).toBe(styleUrl('', 'road'));
    expect(styleUrl('', 'road')).toContain('tile.openstreetmap.org');
  });
  it('style ids', () => expect(MAPTILER_STYLE).toEqual({ road: 'streets-v2-dark', satellite: 'hybrid' }));
});

describe('satellite availability and the remembered choice', () => {
  beforeEach(() => mockMem.clear());
  it('needs a key', () => {
    expect(satelliteAvailable('')).toBe(false);
    expect(satelliteAvailable('   ')).toBe(false);
    expect(satelliteAvailable('k')).toBe(true);
  });
  it('defaults to road, remembers satellite, and goes back', () => {
    expect(getBaseMap()).toBe('road');
    setBaseMap('satellite');
    expect(getBaseMap()).toBe('satellite');
    setBaseMap('road');
    expect(getBaseMap()).toBe('road');
  });
  it('anything unexpected in storage reads as road', () => {
    mockMem.set('map.base', 'hologram');
    expect(getBaseMap()).toBe('road');
  });
});
