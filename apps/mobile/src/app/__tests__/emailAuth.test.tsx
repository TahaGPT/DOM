import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderUI } from '@test/render';
import { clearEmailDraft } from '@/features/auth/email';
import SignUp from '../(auth)/sign-up';
import LogIn from '../(auth)/log-in';
import ResetPassword from '../(auth)/reset-password';

const mockAuth = {
  signUp: jest.fn(),
  signInWithPassword: jest.fn(),
  resend: jest.fn(async () => ({ error: null })),
  resetPasswordForEmail: jest.fn(async () => ({ error: null })),
  verifyOtp: jest.fn(),
  updateUser: jest.fn(),
};
jest.mock('@/lib/supabase', () => ({ getSupabase: () => ({ auth: mockAuth }), isSupabaseConfigured: () => true }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }, Redirect: () => null }));

const type = async (id: string, v: string) => fireEvent.changeText(screen.getByTestId(id), v);
const press = (id: string) =>
  act(async () => {
    await fireEvent.press(screen.getByTestId(id));
  });

beforeEach(() => {
  jest.clearAllMocks();
  clearEmailDraft();
});

it('sign up: problems are named before anything is sent, then the code screen opens', async () => {
  mockAuth.signUp.mockResolvedValue({ data: { session: null }, error: null });
  await renderUI(<SignUp />);
  await type('email-input', 'ali@example');
  await type('password-input', 'short');
  await press('submit-sign-up');
  expect(screen.getByText(/It should look like/)).toBeTruthy();
  expect(screen.getByText('Use at least 8 characters.')).toBeTruthy();
  expect(mockAuth.signUp).not.toHaveBeenCalled();

  await type('email-input', ' Ali@Example.com');
  await type('password-input', 'correct horse');
  await press('submit-sign-up');
  expect(mockAuth.signUp).toHaveBeenCalledWith({ email: 'ali@example.com', password: 'correct horse' });
  expect(router.push).toHaveBeenCalledWith('/verify-email');
});

it('sign up: no code screen when the project signs the rider in directly; a taken email keeps what was typed', async () => {
  mockAuth.signUp.mockResolvedValueOnce({ data: { session: {} }, error: null });
  await renderUI(<SignUp />);
  await type('email-input', 'ali@example.com');
  await type('password-input', 'correct horse');
  await press('submit-sign-up');
  expect(router.push).not.toHaveBeenCalled();
  mockAuth.signUp.mockResolvedValueOnce({ data: {}, error: { code: 'user_already_exists', message: 'x' } });
  await press('submit-sign-up');
  expect(screen.getByText(/already has an account/)).toBeTruthy();
  expect(screen.getByTestId('email-input').props.value).toBe('ali@example.com');
});

it('the password is hidden until the rider asks to see it', async () => {
  await renderUI(<LogIn />);
  expect(screen.getByTestId('password-input').props.secureTextEntry).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Show password' }));
  expect(screen.getByTestId('password-input').props.secureTextEntry).toBe(false);
});

it('log in: wrong details say so; an unconfirmed email gets a new code', async () => {
  mockAuth.signInWithPassword.mockResolvedValueOnce({ error: { code: 'invalid_credentials', message: 'x' } });
  await renderUI(<LogIn />);
  await type('email-input', 'ali@example.com');
  await type('password-input', 'whatever1');
  await press('submit-log-in');
  expect(screen.getByTestId('form-error')).toHaveTextContent(/Email or password is wrong/);
  mockAuth.signInWithPassword.mockResolvedValueOnce({ error: { code: 'email_not_confirmed', message: 'x' } });
  await press('submit-log-in');
  expect(mockAuth.resend).toHaveBeenCalled();
  expect(router.push).toHaveBeenCalledWith('/verify-email');
});

it('reset: never claims the account exists; says so when the password was not saved', async () => {
  mockAuth.verifyOtp.mockResolvedValue({ error: null });
  mockAuth.updateUser.mockResolvedValue({ error: { code: 'same_password', message: 'x' } });
  await renderUI(<ResetPassword />);
  await type('email-input', 'ali@example.com');
  await press('send-reset');
  expect(screen.getByText(/If ali@example.com has a DOM account/)).toBeTruthy();
  await type('code-input', '123456');
  await type('password-input', 'new password');
  await press('save-password');
  expect(mockAuth.verifyOtp).toHaveBeenCalledWith({ email: 'ali@example.com', token: '123456', type: 'recovery' });
  expect(screen.getByText(/your password wasn't changed/)).toBeTruthy();
});
