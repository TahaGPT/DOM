import { act, fireEvent, screen } from '@testing-library/react-native';
import { colors } from '@dom/tokens';
import { renderUI } from '@test/render';
import { kv } from '@/lib/kv';
import { ThemeRoot, THEME_KEY, REVEAL_MS, REVEAL_FADE_MS } from '../theme';
import { Switch, ThemeToggle } from '../components';

const reanimated = jest.requireMock('react-native-reanimated') as { __setReducedMotion: (v: boolean) => void };
const tapAt = { nativeEvent: { pageX: 300, pageY: 40 } };

beforeEach(() => {
  (kv as unknown as { __clear: () => void }).__clear();
  reanimated.__setReducedMotion(false);
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

const App = () => (
  <ThemeRoot testID="root">
    <ThemeToggle />
  </ThemeRoot>
);

it('tapping the moon grows a light disc from the finger, switches under it, then fades it away', async () => {
  await renderUI(<App />);
  await fireEvent.press(screen.getByTestId('theme-toggle'), tapAt);
  const disc = screen.getByTestId('theme-reveal', { includeHiddenElements: true });
  expect(disc).toHaveStyle({ backgroundColor: colors.sun.bg });
  expect(screen.getByTestId('theme-toggle').props.accessibilityState).toMatchObject({ checked: false }); // not yet
  await act(async () => { jest.advanceTimersByTime(REVEAL_MS); });
  expect(screen.getByTestId('root')).toHaveStyle({ backgroundColor: colors.sun.bg });
  expect(kv.get(THEME_KEY)).toBe('sun');
  await act(async () => { jest.advanceTimersByTime(REVEAL_FADE_MS); });
  expect(screen.queryByTestId('theme-reveal', { includeHiddenElements: true })).toBeNull();
});

it('a second tap during the reveal is ignored (no flicker back and forth)', async () => {
  await renderUI(<App />);
  await fireEvent.press(screen.getByTestId('theme-toggle'), tapAt);
  await fireEvent.press(screen.getByTestId('theme-toggle'), tapAt);
  await act(async () => { jest.advanceTimersByTime(REVEAL_MS + REVEAL_FADE_MS); });
  expect(kv.get(THEME_KEY)).toBe('sun');
});

it('keeps the moon and sun glyphs centered inside the toggle bounds', async () => {
  await renderUI(<App />);
  const bounds = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' } as const;
  expect(screen.getByTestId('theme-toggle-moon-glyph')).toHaveStyle(bounds);
  expect(screen.getByTestId('theme-toggle-sun-glyph')).toHaveStyle(bounds);
});

it('Reduce Motion switches instantly with no animation', async () => {
  reanimated.__setReducedMotion(true);
  await renderUI(<App />);
  await fireEvent.press(screen.getByTestId('theme-toggle'), tapAt);
  expect(screen.queryByTestId('theme-reveal', { includeHiddenElements: true })).toBeNull();
  expect(screen.getByTestId('root')).toHaveStyle({ backgroundColor: colors.sun.bg });
});

it('switch: orange track with a pure black knob when on, in both themes', async () => {
  for (const theme of ['dark', 'sun'] as const) {
    const onChange = jest.fn();
    const r = await renderUI(<Switch testID="sw" value accessibilityLabel="Crash detection" onChange={onChange} />, { theme });
    expect(screen.getByTestId('sw-knob')).toHaveStyle({ backgroundColor: '#000000' });
    await fireEvent.press(screen.getByRole('switch', { name: 'Crash detection' }));
    expect(onChange).toHaveBeenCalledWith(false);
    await r.unmount();
  }
});

it('brand orange is the same in dark and Sun mode', () => {
  for (const k of ['brand', 'sos', 'caution', 'ok', 'info', 'onBrand'] as const) expect(colors.sun[k]).toBe(colors.dark[k]);
});
