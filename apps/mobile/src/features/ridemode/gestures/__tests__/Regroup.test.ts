/**
 * Regroup.test.ts (F2.3 §9)
 *
 * Tests Regroup ping & 5 s undo:
 * - sends a ping in group mode
 * - undo within 5 s sends a cancel
 * - undo after 5 s is not possible
 * - solo ride speaks "Not in a group ride" and sends nothing
 */
import { createRegroupController, REGROUP_UNDO_MS } from '../Regroup';

function makeDeps(isGroup: boolean) {
  const sendBroadcast = jest.fn();
  const playGroupPingHaptic = jest.fn();
  const speak = jest.fn();
  const onUndoStateChange = jest.fn();
  const t = (key: string) => {
    const map: Record<string, string> = {
      'gestures.notInGroup': 'Not in a group ride',
      'gestures.regroupSent': 'Regroup sent',
      'gestures.regroupCancelled': 'Regroup cancelled',
    };
    return map[key] ?? key;
  };

  const ctrl = createRegroupController({
    isGroupRide: () => isGroup,
    sendBroadcast,
    playGroupPingHaptic,
    speak,
    onUndoStateChange,
    t,
  });

  return { ctrl, sendBroadcast, playGroupPingHaptic, speak, onUndoStateChange };
}

describe('createRegroupController', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('sends regroup ping and opens 5 s undo window in group mode', () => {
    const { ctrl, sendBroadcast, playGroupPingHaptic, speak, onUndoStateChange } = makeDeps(true);

    const sent = ctrl.send();
    expect(sent).toBe(true);
    expect(sendBroadcast).toHaveBeenCalledWith({ kind: 'regroup' });
    expect(playGroupPingHaptic).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith('Regroup sent');
    expect(onUndoStateChange).toHaveBeenCalledWith(true);
    expect(ctrl.isUndoOpen()).toBe(true);
  });

  it('sends regroup_cancel when undone within 5 s', () => {
    const { ctrl, sendBroadcast, speak } = makeDeps(true);

    ctrl.send();
    jest.advanceTimersByTime(2000);
    const undone = ctrl.undo();

    expect(undone).toBe(true);
    expect(sendBroadcast).toHaveBeenLastCalledWith({ kind: 'regroup_cancel' });
    expect(speak).toHaveBeenLastCalledWith('Regroup cancelled');
    expect(ctrl.isUndoOpen()).toBe(false);
  });

  it('cannot undo after 5 s window expires', () => {
    const { ctrl, sendBroadcast } = makeDeps(true);

    ctrl.send();
    jest.advanceTimersByTime(REGROUP_UNDO_MS + 100);
    expect(ctrl.isUndoOpen()).toBe(false);

    const undone = ctrl.undo();
    expect(undone).toBe(false);
    expect(sendBroadcast).toHaveBeenCalledTimes(1);
  });

  it('speaks "Not in a group ride" and sends nothing in solo mode', () => {
    const { ctrl, sendBroadcast, speak } = makeDeps(false);

    const sent = ctrl.send();
    expect(sent).toBe(false);
    expect(sendBroadcast).not.toHaveBeenCalled();
    expect(speak).toHaveBeenCalledWith('Not in a group ride');
  });
});

