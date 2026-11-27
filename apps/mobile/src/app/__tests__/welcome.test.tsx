import { screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import Welcome from '../index';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

it('renders the translated welcome copy, the env label and the dev gallery link in non-prod builds', async () => {
  await renderUI(<Welcome />);
  expect(screen.getByRole('header')).toHaveTextContent('Ride together. Ride safe.');
  expect(screen.getByTestId('env-label')).toHaveTextContent('Environment: local');
  expect(screen.getByRole('button', { name: 'Component gallery (dev)' })).toBeTruthy();
});
