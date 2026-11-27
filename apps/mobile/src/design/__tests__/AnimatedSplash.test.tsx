import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AnimatedSplash, IMAGE_FALLBACK_MS, TIMING, TOTAL_MS, WHEEL, SPLASH_SIZE } from '../AnimatedSplash';
import { SPARKS, SPARK_ORIGIN, SPEED_LINES } from '../splashGeometry';

// Reanimated 4 needs its native UI runtime, which Jest doesn't have. This minimal stand-in renders plain views and
// lets the test control Reduce Motion; the behaviour under test (timing, onFinish once, a11y) is plain React.
const mockUseReducedMotion = jest.fn(() => false);
jest.mock('react-native-reanimated', () => {
  const RN = jest.requireActual('react-native');
  const sv = (v: unknown) => ({ value: v });
  return {
    __esModule: true,
    default: { View: RN.View, createAnimatedComponent: (c: unknown) => c },
    useReducedMotion: () => mockUseReducedMotion(),
    useSharedValue: sv,
    useAnimatedProps: (f: () => object) => f(),
    useAnimatedStyle: (f: () => object) => f(),
    withTiming: (v: unknown) => v,
    withDelay: (_d: number, v: unknown) => v,
    Easing: { out: () => () => 0, in: () => () => 0, cubic: () => 0, linear: () => 0 },
  };
});
const useReducedMotion = mockUseReducedMotion;

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  useReducedMotion.mockReturnValue(false);
});

const hidden = { includeHiddenElements: true } as const;
const loadEmblem = () => act(() => fireEvent(screen.getByTestId('splash-emblem', hidden), 'load'));

it('waits for the emblem to load before starting (no black-screen "blink"), then hides the native splash once', async () => {
  const onFinish = jest.fn();
  const onReady = jest.fn();
  await render(<AnimatedSplash onFinish={onFinish} onReady={onReady} />);
  await act(() => jest.advanceTimersByTime(1000)); // image still loading
  expect(onReady).not.toHaveBeenCalled();
  expect(onFinish).not.toHaveBeenCalled();
  expect(screen.queryByTestId('splash-tyre', hidden)).toBeNull();

  await loadEmblem();
  expect(onReady).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId('splash-tyre', hidden)).toBeTruthy();
});

it('after the emblem loads: 2 motion loops + ride-off exit (~1.6 s), then finishes exactly once', async () => {
  const onFinish = jest.fn();
  await render(<AnimatedSplash onFinish={onFinish} />);
  await loadEmblem();
  expect(TIMING.loops).toBe(2);
  expect(TOTAL_MS).toBe(TIMING.loop * TIMING.loops + TIMING.exit + TIMING.overlayFade);
  expect(TOTAL_MS).toBeGreaterThanOrEqual(1400);
  expect(TOTAL_MS).toBeLessThan(2000);
  await act(() => jest.advanceTimersByTime(TOTAL_MS - 1));
  expect(onFinish).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTime(1));
  expect(onFinish).toHaveBeenCalledTimes(1);
  await act(() => jest.advanceTimersByTime(5000));
  expect(onFinish).toHaveBeenCalledTimes(1);
});

it('never gets stuck: starts anyway after the fallback if the image never loads', async () => {
  const onFinish = jest.fn();
  const onReady = jest.fn();
  await render(<AnimatedSplash onFinish={onFinish} onReady={onReady} />);
  await act(() => jest.advanceTimersByTime(IMAGE_FALLBACK_MS));
  expect(onReady).toHaveBeenCalledTimes(1);
  await act(() => jest.advanceTimersByTime(TOTAL_MS));
  expect(onFinish).toHaveBeenCalledTimes(1);
});

it('an image error also starts the splash instead of hanging', async () => {
  const onFinish = jest.fn();
  await render(<AnimatedSplash onFinish={onFinish} />);
  await act(() => fireEvent(screen.getByTestId('splash-emblem', hidden), 'error'));
  await act(() => jest.advanceTimersByTime(TOTAL_MS));
  expect(onFinish).toHaveBeenCalledTimes(1);
});

it('with Reduce Motion: static emblem only (no tyre, lines or sparks) and finishes as soon as it is ready', async () => {
  useReducedMotion.mockReturnValue(true);
  const onFinish = jest.fn();
  await render(<AnimatedSplash onFinish={onFinish} />);
  await loadEmblem();
  expect(screen.queryByTestId('splash-tyre', hidden)).toBeNull();
  await act(() => jest.advanceTimersByTime(0));
  expect(onFinish).toHaveBeenCalledTimes(1);
});

it('is hidden from screen readers, never blocks touches, and disables Android\'s image fade-in', async () => {
  await render(<AnimatedSplash onFinish={() => {}} />);
  expect(screen.queryByTestId('splash-emblem')).toBeNull(); // default queries respect accessibility
  const root = screen.getByTestId('animated-splash', hidden);
  expect(root.props.pointerEvents).toBe('none');
  expect(root.props.importantForAccessibility).toBe('no-hide-descendants');
  expect(screen.getByTestId('splash-emblem', hidden).props.fadeDuration).toBe(0);
  // explicit 200×200 — never rely on the image's natural 1024 px size
  const style = [screen.getByTestId('splash-emblem', hidden).props.style].flat();
  expect(style).toEqual(expect.arrayContaining([expect.objectContaining({ width: SPLASH_SIZE, height: SPLASH_SIZE })]));
});

it('matches the native splash frame; motion geometry stays on the bike and behind it', () => {
  expect(SPLASH_SIZE).toBe(200); // = imageWidth in app.config.ts
  const { cx, cy, rim } = WHEEL;
  expect(cx + rim).toBeLessThanOrEqual(1);
  expect(cy + rim).toBeLessThanOrEqual(1);
  expect(cx - rim).toBeGreaterThanOrEqual(0);
  expect(IMAGE_FALLBACK_MS).toBeLessThan(2000);
  // the bike faces left: speed lines start in the rear half and sparks fly backwards (to the right)
  for (const l of SPEED_LINES) expect(l.x).toBeGreaterThan(SPLASH_SIZE / 2);
  for (const s of SPARKS) expect(s.dx).toBeGreaterThan(0);
  expect(SPARK_ORIGIN.y).toBeGreaterThan(cy * SPLASH_SIZE); // under the wheel centre (contact patch)
});
