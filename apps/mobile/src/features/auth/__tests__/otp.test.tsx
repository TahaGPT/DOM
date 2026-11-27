import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import OtpScreen from '@/app/(auth)/otp';
import PhoneScreen from '@/app/(auth)/phone';
import { sendCode, verifyCode } from '../authApi';
import { RESEND_SECONDS, clearDraft, markSent, setDigits, useAuthDraft } from '../draft';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  Redirect: () => null,
}));
jest.mock('../authApi', () => ({
  ...jest.requireActual('../authApi'),
  sendCode: jest.fn(async () => {}),
  verifyCode: jest.fn(async () => {}),
}));

const { router } = jest.requireMock('expo-router');

beforeEach(() => {
  jest.clearAllMocks();
  clearDraft();
});
afterEach(() => jest.useRealTimers());

it('submits automatically as soon as the 6th digit is entered', async () => {
  markSent('+923001234567');
  await renderUI(<OtpScreen />);
  expect(screen.getByText('Enter the 6-digit code sent to +92\u00A0300\u00A0•••\u00A0••67')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('otp-input'), '12345');
  expect(verifyCode).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('otp-input'), '123456');
  expect(verifyCode).toHaveBeenCalledWith('+923001234567', '123456');
});

it('a wrong code explains what to do and clears the boxes for another try', async () => {
  (verifyCode as jest.Mock).mockRejectedValueOnce({ status: 400, code: 'otp_expired', message: 'Token has expired or is invalid' });
  markSent('+923001234567');
  await renderUI(<OtpScreen />);
  await fireEvent.changeText(screen.getByTestId('otp-input'), '000000');
  expect(await screen.findByTestId('otp-error')).toHaveTextContent(/That code didn't match\. Check the latest SMS or tap Resend in \d:\d\d\./);
  expect(screen.getByTestId('otp-input').props.value).toBe('');
});

it('Resend stays disabled, with its reason, until the timer ends', async () => {
  jest.useFakeTimers({ now: new Date('2026-11-27T10:00:00Z') });
  markSent('+923001234567', Date.now());
  await renderUI(<OtpScreen />);
  const resend = () => screen.getByTestId('resend-code');
  expect(resend()).toBeDisabled();
  expect(resend()).toHaveTextContent('Resend in 1:00');
  await fireEvent.press(resend());
  expect(sendCode).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(RESEND_SECONDS * 1000 + 1000));
  expect(resend()).toHaveTextContent('Resend code');
  expect(resend()).not.toBeDisabled();
});

it('"Change number" goes back and the phone screen still shows the number', async () => {
  setDigits('3001234567');
  markSent('+923001234567');
  const otp = await renderUI(<OtpScreen />);
  await fireEvent.press(screen.getByTestId('change-number'));
  expect(router.back).toHaveBeenCalled();
  await otp.unmount();
  await renderUI(<PhoneScreen />);
  expect(screen.getByTestId('phone-input').props.value).toBe('300 1234567');
});

describe('phone screen', () => {
  it('an invalid number cannot be sent and the message explains the format', async () => {
    await renderUI(<PhoneScreen />);
    expect(screen.getByTestId('phone-input-prefix')).toHaveTextContent('+92');
    await fireEvent.changeText(screen.getByTestId('phone-input'), '12345');
    await fireEvent.press(screen.getByTestId('send-code'));
    expect(screen.getByTestId('phone-input-error')).toHaveTextContent('Pakistani mobile numbers start with 3 and have 10 digits.');
    expect(sendCode).not.toHaveBeenCalled();
  });

  it('a valid number in any common format sends a code to the E.164 number and opens the code screen', async () => {
    await renderUI(<PhoneScreen />);
    await fireEvent.changeText(screen.getByTestId('phone-input'), '0300 1234567');
    expect(screen.getByTestId('phone-input').props.value).toBe('300 1234567');
    await fireEvent.press(screen.getByTestId('send-code'));
    expect(sendCode).toHaveBeenCalledWith('+923001234567');
    expect(router.push).toHaveBeenCalledWith('/otp');
    expect(useAuthDraft.getState().e164).toBe('+923001234567');
  });

  it('rate limiting is explained, not swallowed', async () => {
    (sendCode as jest.Mock).mockRejectedValueOnce({ status: 429, code: 'over_sms_send_rate_limit', message: 'rate limit' });
    await renderUI(<PhoneScreen />);
    await fireEvent.changeText(screen.getByTestId('phone-input'), '3001234567');
    await fireEvent.press(screen.getByTestId('send-code'));
    expect(await screen.findByTestId('phone-input-error')).toHaveTextContent('Too many tries. Please wait 5 minutes.');
  });
});
