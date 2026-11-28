/**
 * useActiveBike unit tests (F1.4).
 */
import { renderHook } from '@testing-library/react-native';
import { useActiveBike } from '../useActiveBike';
import { useBikes } from '../useBikes';
import type { Bike } from '../api';

jest.mock('../useBikes');
const mockUseBikes = useBikes as jest.MockedFunction<typeof useBikes>;

const BASE_BIKE: Bike = {
  id: '1',
  userId: 'u1',
  make: 'Honda',
  model: 'CG 125',
  year: 2021,
  fuelType: 'petrol',
  tankLitres: 9,
  rangeKm: null,
  odometerKm: 0,
  engineCc: null,
  nickname: null,
  regNumber: null,
  colour: null,
  photoPath: null,
  isPrimary: false,
  deletedAt: null,
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
};

function makeBike(overrides: Partial<Bike>): Bike {
  return { ...BASE_BIKE, ...overrides };
}

function mockBikes(bikes: Bike[]) {
  mockUseBikes.mockReturnValue({
    bikes,
    loading: false,
    error: null,
    reload: jest.fn(),
    add: jest.fn(),
    update: jest.fn(),
    softDelete: jest.fn(),
    restore: jest.fn(),
    setPrimary: jest.fn(),
    atFreeLimit: bikes.length >= 1,
  });
}

describe('useActiveBike', () => {
  it('returns null when there are no bikes', async () => {
    mockBikes([]);
    const { result } = await renderHook(() => useActiveBike());
    expect(result.current).toBeNull();
  });

  it('returns the primary bike when one is set', async () => {
    const a = makeBike({ id: '1', isPrimary: false });
    const b = makeBike({ id: '2', isPrimary: true });
    mockBikes([a, b]);
    const { result } = await renderHook(() => useActiveBike());
    expect(result.current?.id).toBe('2');
  });

  it('falls back to the first bike when no primary is set', async () => {
    const a = makeBike({ id: '1', isPrimary: false });
    const b = makeBike({ id: '2', isPrimary: false });
    mockBikes([a, b]);
    const { result } = await renderHook(() => useActiveBike());
    expect(result.current?.id).toBe('1');
  });

  it('returns the only bike even if not marked primary', async () => {
    const a = makeBike({ id: '1', isPrimary: false });
    mockBikes([a]);
    const { result } = await renderHook(() => useActiveBike());
    expect(result.current?.id).toBe('1');
  });

  it('exposes fuelType from the active bike', async () => {
    const a = makeBike({ id: '1', fuelType: 'ev', isPrimary: true });
    mockBikes([a]);
    const { result } = await renderHook(() => useActiveBike());
    expect(result.current?.fuelType).toBe('ev');
  });
});

