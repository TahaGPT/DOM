import { act, fireEvent, screen } from '@testing-library/react-native';
import { REVEAL_FADE_MS, REVEAL_MS } from '@/design/theme';
import { renderUI } from '@test/render';
import Gallery from '../dev/gallery';

jest.mock('expo-router', () => ({ Redirect: () => null, Stack: { Screen: () => null }, router: { push: jest.fn() } }));

it('renders every section and reports all contrast pairs passing', async () => {
  await renderUI(<Gallery />);
  expect(screen.getByTestId('gallery')).toBeTruthy();
  expect(screen.getByTestId('contrast-summary').props.accessibilityLabel).toBe('All 58 colour pairs pass');
  for (const h of ['Buttons', 'Chips & status', 'Inputs', 'Cards & lists', 'Sheets, dialogs & toasts', 'RideMode numerals']) {
    expect(screen.getByRole('header', { name: h })).toBeTruthy();
  }
});

it('the moon/sun toggle switches to Sun (after the reveal) and Sun still passes every contrast pair', async () => {
  jest.useFakeTimers();
  await renderUI(<Gallery />);
  const toggle = screen.getByTestId('theme-toggle');
  expect(toggle.props.accessibilityState).toMatchObject({ checked: false });
  await fireEvent.press(toggle);
  await act(async () => { jest.advanceTimersByTime(REVEAL_MS + REVEAL_FADE_MS); });
  expect(screen.getByTestId('theme-toggle').props.accessibilityState).toMatchObject({ checked: true });
  expect(screen.getByTestId('theme-toggle').props.accessibilityHint).toBe('Switches to the dark theme');
  expect(screen.getByTestId('contrast-summary').props.accessibilityLabel).toBe('All 58 colour pairs pass');
  jest.useRealTimers();
});

it('text size is chosen with three icon buttons, announced as percentages', async () => {
  await renderUI(<Gallery />);
  expect(screen.getByRole('radio', { name: 'Text size 100 percent' }).props.accessibilityState).toMatchObject({ selected: true });
  await fireEvent.press(screen.getByRole('radio', { name: 'Text size 200 percent' }));
  expect(screen.getByRole('radio', { name: 'Text size 200 percent' }).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByRole('radio', { name: 'Text size 100 percent' }).props.accessibilityState).toMatchObject({ selected: false });
});
