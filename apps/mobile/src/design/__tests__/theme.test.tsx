import { act, render, screen } from '@testing-library/react-native';
import { Component, useEffect, type ReactNode } from 'react';
import { Text } from 'react-native';
import { colors } from '@dom/tokens';
import { kv } from '@/lib/kv';
import { resolveTheme, ThemeProvider, THEME_KEY, useTheme, type ThemeValue } from '../theme';

/** Probe hands the current theme value out through a callback after each render (no render-time side effects). */
let api: ThemeValue;
const capture = (v: ThemeValue) => {
  api = v;
};
function Probe() {
  const value = useTheme();
  useEffect(() => capture(value));
  return <Text testID="name">{value.name}</Text>;
}

beforeEach(() => (kv as unknown as { __clear: () => void }).__clear());

it('resolves preferences: auto is dark unless RideMode turns Sun on', () => {
  expect(resolveTheme('dark', true)).toBe('dark');
  expect(resolveTheme('sun', false)).toBe('sun');
  expect(resolveTheme('auto', false)).toBe('dark');
  expect(resolveTheme('auto', true)).toBe('sun');
});

it('defaults to dark, switches to Sun instantly and persists the choice', async () => {
  await render(<ThemeProvider><Probe /></ThemeProvider>);
  expect(screen.getByTestId('name')).toHaveTextContent('dark');
  expect(api.colors.bg).toBe(colors.dark.bg);
  await act(() => api.setPreference('sun'));
  expect(screen.getByTestId('name')).toHaveTextContent('sun');
  expect(api.colors.bg).toBe(colors.sun.bg);
  expect(kv.get(THEME_KEY)).toBe('sun');
});

it('restores the saved preference on next launch', async () => {
  kv.set(THEME_KEY, 'sun');
  await render(<ThemeProvider><Probe /></ThemeProvider>);
  expect(screen.getByTestId('name')).toHaveTextContent('sun');
});

it('an unknown saved value falls back to dark', async () => {
  kv.set(THEME_KEY, 'purple');
  await render(<ThemeProvider><Probe /></ThemeProvider>);
  expect(screen.getByTestId('name')).toHaveTextContent('dark');
});

it('auto + RideMode Sun toggle', async () => {
  await render(<ThemeProvider initial="auto"><Probe /></ThemeProvider>);
  expect(screen.getByTestId('name')).toHaveTextContent('dark');
  await act(async () => api.setRideSun(true));
  expect(screen.getByTestId('name')).toHaveTextContent('sun');
});

class Catch extends Component<{ children: ReactNode; onError: (e: Error) => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: Error) {
    this.props.onError(e);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

it('useTheme outside a provider fails loudly with a clear message', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  const onError = jest.fn();
  await render(<Catch onError={onError}><Probe /></Catch>);
  expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/ThemeProvider/) }));
});
