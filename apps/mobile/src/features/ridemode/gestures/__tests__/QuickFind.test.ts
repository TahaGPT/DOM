/**
 * QuickFind.test.ts (F2.3 §9)
 *
 * Tests two-step fuel / EV quick-find:
 * - first swipe -> pending + speech
 * - second swipe within 5 s -> navigate intent
 * - at 5.1 s -> cancelled + cleared
 * - EV bike -> queries `ev` category
 */
import { createQuickFindController, QUICK_FIND_WINDOW_MS, type NearbyPoi } from '../QuickFind';

const FUEL_POI: NearbyPoi = {
  id: 'pso-1',
  name: 'PSO Pump',
  category: 'fuel',
  distanceKm: 2.3,
  lat: 33.72,
  lng: 73.04,
};

const EV_POI: NearbyPoi = {
  id: 'ev-1',
  name: 'Shell EV',
  category: 'ev',
  distanceKm: 3.1,
  lat: 33.73,
  lng: 73.05,
};

function makeDeps(fuelType: string = 'petrol') {
  const speak = jest.fn();
  const playConfirmHaptic = jest.fn();
  const onNavigate = jest.fn();
  const onStateChange = jest.fn();
  const placesNearby = jest.fn(async ({ category }: { category: 'fuel' | 'ev' }) =>
    category === 'ev' ? [EV_POI] : [FUEL_POI],
  );
  const t = (key: string, opts?: Record<string, string | number>) => {
    if (key === 'gestures.quickFindNearestFuel') return `Fuel: ${opts?.name} ${opts?.dist} km`;
    if (key === 'gestures.quickFindNearestEv') return `EV: ${opts?.name} ${opts?.dist} km`;
    if (key === 'gestures.quickFindNavigating') return `Go: ${opts?.name}`;
    if (key === 'gestures.cancelled') return 'Cancelled';
    return key;
  };

  const ctrl = createQuickFindController({
    placesNearby,
    getFuelType: () => fuelType,
    speak,
    playConfirmHaptic,
    onNavigate,
    onStateChange,
    t,
  });

  return { ctrl, speak, playConfirmHaptic, onNavigate, onStateChange, placesNearby };
}

describe('createQuickFindController', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('first swipe enters pending state and speaks nearest fuel', async () => {
    const { ctrl, speak, onNavigate, placesNearby } = makeDeps('petrol');

    const res = await ctrl.trigger();
    expect(res).toBe('pending');
    expect(placesNearby).toHaveBeenCalledWith({ category: 'fuel', limit: 1 });
    expect(speak).toHaveBeenCalledWith('Fuel: PSO Pump 2.3 km');
    expect(onNavigate).not.toHaveBeenCalled();
    expect(ctrl.getPending()).toEqual(FUEL_POI);
  });

  it('second swipe within 5 s triggers navigation', async () => {
    const { ctrl, onNavigate, speak } = makeDeps('petrol');

    await ctrl.trigger();
    jest.advanceTimersByTime(2000);
    const res = await ctrl.trigger();

    expect(res).toBe('confirmed');
    expect(onNavigate).toHaveBeenCalledWith(FUEL_POI);
    expect(speak).toHaveBeenLastCalledWith('Go: PSO Pump');
    expect(ctrl.getPending()).toBeNull();
  });

  it('cancels after 5.1 s timeout', async () => {
    const { ctrl, onNavigate, speak } = makeDeps('petrol');

    await ctrl.trigger();
    jest.advanceTimersByTime(QUICK_FIND_WINDOW_MS + 100);

    expect(ctrl.getPending()).toBeNull();
    expect(speak).toHaveBeenLastCalledWith('Cancelled');
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('uses ev category when active bike fuelType is ev', async () => {
    const { ctrl, placesNearby, speak } = makeDeps('ev');

    await ctrl.trigger();
    expect(placesNearby).toHaveBeenCalledWith({ category: 'ev', limit: 1 });
    expect(speak).toHaveBeenCalledWith('EV: Shell EV 3.1 km');
  });
});

