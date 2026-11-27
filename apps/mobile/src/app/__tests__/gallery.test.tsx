import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import Gallery from '../dev/gallery';

jest.mock('expo-router', () => ({ Redirect: () => null, Stack: { Screen: () => null }, router: { push: jest.fn() } }));

it('renders every section and reports all contrast pairs passing', async () => {
  await renderUI(<Gallery />);
  expect(screen.getByTestId('gallery')).toBeTruthy();
  expect(screen.getByTestId('contrast-summary').props.accessibilityLabel).toBe('All 47 colour pairs pass');
  for (const h of ['Buttons', 'Chips & status', 'Inputs', 'Cards & lists', 'Sheets, dialogs & toasts', 'RideMode numerals']) {
    expect(screen.getByRole('header', { name: h })).toBeTruthy();
  }
});

it('switching to Sun mode re-renders instantly and Sun still passes every contrast pair', async () => {
  await renderUI(<Gallery />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Sun' }));
  expect(screen.getByRole('radio', { name: 'Sun' }).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByTestId('contrast-summary').props.accessibilityLabel).toBe('All 47 colour pairs pass');
});
