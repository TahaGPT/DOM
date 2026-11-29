import { screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import SignIn from '../(auth)/sign-in';
import { useSession } from '@/features/auth/session';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/features/auth/authApi', () => ({
  canAttemptAuth: jest.fn(() => true),
  signInWithProvider: jest.fn(),
  classifyAuthError: jest.fn(),
}));

it('renders the sign-in choices, the env label and the dev links in non-prod builds', async () => {
  useSession.setState({ configured: true });
  await renderUI(<SignIn />);
  expect(screen.getByRole('header')).toHaveTextContent('Ride together. Ride safe.');
  expect(screen.getByRole('button', { name: 'Continue with phone' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeTruthy();
  expect(screen.getByTestId('env-label')).toHaveTextContent('Environment: local');
  expect(screen.getByRole('button', { name: 'Component gallery (dev)' })).toBeTruthy();
});

it('a build with no server settings says so and disables sign-in with the reason', async () => {
  useSession.setState({ configured: false });
  await renderUI(<SignIn />);
  expect(screen.getByTestId('sign-in-blocked')).toHaveTextContent(/isn't connected to the DOM server/);
  expect(screen.getByTestId('continue-phone')).toBeDisabled();
});
