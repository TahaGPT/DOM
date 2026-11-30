import { screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { StatusStrip } from '../StatusStrip';

jest.mock('expo-battery', () => ({ getBatteryLevelAsync: jest.fn(async () => 0.8), addBatteryLevelListener: jest.fn(() => ({ remove: jest.fn() })) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

it('renders without the “Maximum update depth exceeded” loop', async () => {
  const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
  await renderUI(<StatusStrip />);
  expect(screen.getByTestId('status-strip')).toBeTruthy();
  expect(errors.mock.calls.some((c) => /Maximum update depth|getSnapshot should be cached/.test(String(c[0])))).toBe(false);
  errors.mockRestore();
});
