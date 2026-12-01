import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { FindBike } from '../FindBike';
import { getParking, saveParking } from '../store';

const mockMem = new Map<string, string>();
const mockLoc: { latest: { lat: number; lng: number; acc: number; speed: number } | null } = { latest: null };
jest.mock('@/lib/kv', () => ({
  kv: {
    get: (k: string) => mockMem.get(k) ?? null,
    set: (k: string, v: string) => void mockMem.set(k, v),
    remove: (k: string) => void mockMem.delete(k),
    getJson: <T,>(k: string, f: T): T => (mockMem.has(k) ? (JSON.parse(mockMem.get(k)!) as T) : f),
  },
}));
jest.mock('@/sim/sensors', () => ({ useCurrentLocation: () => mockLoc, locationHub: { snapshot: () => mockLoc } }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('@/features/documents/documentsStore', () => ({ storePhoto: async (u: string) => u }));
jest.mock('../heading', () => ({ useHeading: () => 90 }));
jest.mock('../reminder', () => ({ REMINDER_OPTIONS_MIN: [30, 60, 120], scheduleParkingReminder: jest.fn(async () => 'rid'), cancelParkingReminder: jest.fn(async () => {}) }));

describe('FindBike', () => {
  beforeEach(() => {
    mockMem.clear();
    mockLoc.latest = { lat: 33.7, lng: 73, acc: 5, speed: 0 };
  });
  it('nothing saved: explains and offers Save parking, which saves from the GPS fix', async () => {
    await renderUI(<FindBike />);
    expect(screen.getByTestId('parking-empty')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('parking-save'));
    expect(getParking()).toMatchObject({ lat: 33.7, lng: 73 });
    expect(screen.getByTestId('parking-find')).toBeTruthy();
  });
  it('no GPS yet: does not save a fake position', async () => {
    mockLoc.latest = null;
    await renderUI(<FindBike />);
    await fireEvent.press(screen.getByTestId('parking-save'));
    expect(getParking()).toBeNull();
  });
  it('shows distance in metres and an arrow turned toward the bike', async () => {
    saveParking({ lat: 33.7, lng: 73.001, acc: 5 }); // ~92 m east; phone faces east (mocked 90°)
    await renderUI(<FindBike />);
    expect(screen.getByTestId('parking-distance')).toHaveTextContent('90 m');
    expect(screen.getByTestId('parking-arrow').props.accessibilityLabel).toMatch(/0 degrees/);
  });
  it('weak GPS at save time suggests a photo', async () => {
    saveParking({ lat: 33.7, lng: 73.001, acc: 45 });
    await renderUI(<FindBike />);
    expect(screen.getByTestId('parking-weak')).toHaveTextContent('GPS is weak here (±45 m). A photo will help you find it.');
  });
  it('a good fix shows no weak-GPS hint', async () => {
    saveParking({ lat: 33.7, lng: 73.001, acc: 6 });
    await renderUI(<FindBike />);
    expect(screen.queryByTestId('parking-weak')).toBeNull();
  });
  it('automatic spots say how they were saved', async () => {
    saveParking({ lat: 33.7, lng: 73.001, acc: 6 }, { auto: true });
    await renderUI(<FindBike />);
    expect(screen.getByText('Saved automatically when your ride ended')).toBeTruthy();
  });
  it('"Got my bike" clears it and the screen goes back to the empty state', async () => {
    saveParking({ lat: 33.7, lng: 73.001, acc: 6 });
    await renderUI(<FindBike />);
    await fireEvent.press(screen.getByTestId('parking-got-it'));
    expect(getParking()).toBeNull();
    expect(screen.getByTestId('parking-empty')).toBeTruthy();
  });
});
