/**
 * confirmations.test.ts (F2.4 §9)
 *
 * Tests consequential command confirmation:
 * - "SOS" asks for confirmation
 * - "yes, send" dispatches callback
 * - 5 s silence cancels
 */
import { CONFIRM_TIMEOUT_MS, createConfirmationController } from '../confirmations';

describe('createConfirmationController', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  function setup() {
    const speak = jest.fn();
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    const ctrl = createConfirmationController({
      speak,
      onConfirm,
      onCancel,
      t: (k) => k,
    });
    return { ctrl, speak, onConfirm, onCancel };
  }

  it('asks for confirmation on SOS and dispatches on "yes, send"', () => {
    const { ctrl, speak, onConfirm } = setup();

    ctrl.request('sos');
    expect(ctrl.getPending()).toBe('sos');
    expect(speak).toHaveBeenCalledWith('voice.confirmSosPrompt');

    const handled = ctrl.handleUtterance('yes, send');
    expect(handled).toBe(true);
    expect(onConfirm).toHaveBeenCalledWith('sos');
    expect(ctrl.getPending()).toBeNull();
  });

  it('cancels after 5 s of silence', () => {
    const { ctrl, speak, onConfirm, onCancel } = setup();

    ctrl.request('sos');
    jest.advanceTimersByTime(CONFIRM_TIMEOUT_MS + 50);

    expect(ctrl.getPending()).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenLastCalledWith('voice.cancelled');
  });
});

