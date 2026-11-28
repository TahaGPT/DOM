/**
 * lockout.test.ts (F2.2 §9)
 *
 * Tests for useSpeedLockout():
 * - locks when speed > 10 km/h
 * - doesn't flicker at 9–11 km/h (hysteresis neutral zone)
 * - unlocks after 3 s sustained below 5 km/h
 */
import { act, renderHook } from '@testing-library/react-native';
import { useSpeedLockout } from '../lockout';

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockLastFix = { speed: 0 }; // m/s

jest.mock('@/features/ride/rideStore', () => ({
  useRideStore: (selector: (s: { lastFix: { speed: number } | null }) => unknown) =>
    selector({ lastFix: mockLastFix }),
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

function setSpeedKmh(kmh: number) {
  mockLastFix.speed = kmh / 3.6;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('useSpeedLockout', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    setSpeedKmh(0);
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('starts unlocked at 0 km/h', async () => {
    const { result } = await renderHook(() => useSpeedLockout());
    expect(result.current.locked).toBe(false);
  });

  it('locks when speed rises above 10 km/h', async () => {
    setSpeedKmh(15);
    const { result } = await renderHook(() => useSpeedLockout());

    expect(result.current.locked).toBe(true);
  });

  it('stays locked in the hysteresis zone (5–10 km/h)', async () => {
    setSpeedKmh(15);
    const { result, rerender } = await renderHook(() => useSpeedLockout());

    expect(result.current.locked).toBe(true);

    // Drop to hysteresis zone — still locked
    setSpeedKmh(8);
    await rerender({});
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });

    expect(result.current.locked).toBe(true);
  });

  it('unlocks after 3 s sustained below 5 km/h', async () => {
    setSpeedKmh(15);
    const { result, rerender } = await renderHook(() => useSpeedLockout());

    expect(result.current.locked).toBe(true);

    // Drop below 5 km/h — commit rerender so useEffect starts the 3s timer
    setSpeedKmh(3);
    await rerender({});
    await act(async () => {
      jest.advanceTimersByTime(2999);
    });
    expect(result.current.locked).toBe(true);

    await act(async () => {
      jest.advanceTimersByTime(2);
    });
    expect(result.current.locked).toBe(false);
  });

  it('cancels unlock if speed rises back during hysteresis', async () => {
    setSpeedKmh(15);
    const { result, rerender } = await renderHook(() => useSpeedLockout());

    // Drop below 5 → start unlock timer
    setSpeedKmh(3);
    await rerender({});
    await act(async () => {
      jest.advanceTimersByTime(1500);
    });

    // Speed goes back up
    setSpeedKmh(12);
    await rerender({});
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });

    expect(result.current.locked).toBe(true);
  });
});
