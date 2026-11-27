import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { HoldButton, SosButton } from '../HoldButton';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('HoldButton (constraint for consequential actions)', () => {
  it('released at 2.9 s → onCancel, NOT onComplete', async () => {
    const onComplete = jest.fn();
    const onCancel = jest.fn();
    await renderUI(<HoldButton label="Send SOS" onComplete={onComplete} onCancel={onCancel} />);
    const btn = screen.getByRole('button', { name: 'Send SOS' });
    await fireEvent(btn, 'pressIn');
    expect(screen.getByTestId('hold-feedback')).toHaveTextContent('Keep holding…');
    await act(async () => {
    jest.advanceTimersByTime(2900);
  });
    await fireEvent(btn, 'pressOut');
    await act(async () => {
    jest.advanceTimersByTime(5000);
  });
    expect(onComplete).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('held the full 3 s → onComplete exactly once (release afterwards does not cancel)', async () => {
    const onComplete = jest.fn();
    const onCancel = jest.fn();
    await renderUI(<HoldButton label="Send SOS" onComplete={onComplete} onCancel={onCancel} />);
    const btn = screen.getByRole('button', { name: 'Send SOS' });
    await fireEvent(btn, 'pressIn');
    await act(async () => {
    jest.advanceTimersByTime(3000);
  });
    await fireEvent(btn, 'pressOut');
    await act(async () => {
    jest.advanceTimersByTime(5000);
  });
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('tells screen-reader users how long to hold', async () => {
    await renderUI(<HoldButton label="Discard" durationMs={2000} onComplete={() => {}} />);
    expect(screen.getByRole('button', { name: 'Discard' }).props.accessibilityHint).toBe('Press and hold for 2 seconds');
  });
});

describe('SosButton', () => {
  it('pill only OPENS the SOS screen — a tap never sends anything', async () => {
    const onPress = jest.fn();
    await renderUI(<SosButton variant="pill" onPress={onPress} />);
    const pill = screen.getByRole('button', { name: 'SOS' });
    expect(pill.props.accessibilityHint).toMatch(/Nothing is sent yet/);
    await fireEvent.press(pill);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('ride variant is hold-to-send: a tap does nothing, 3 s hold sends', async () => {
    const onHold = jest.fn();
    await renderUI(<SosButton variant="ride" onHoldComplete={onHold} />);
    const btn = screen.getByRole('button', { name: 'SOS' });
    await fireEvent(btn, 'pressIn');
    await fireEvent(btn, 'pressOut');
    await act(async () => {
    jest.advanceTimersByTime(4000);
  });
    expect(onHold).not.toHaveBeenCalled();
    await fireEvent(btn, 'pressIn');
    await act(async () => {
    jest.advanceTimersByTime(3000);
  });
    expect(onHold).toHaveBeenCalledTimes(1);
  });
});
