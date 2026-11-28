/**
 * actions.test.ts (F2.3 §9)
 *
 * Tests that:
 * - default map resolves each of the 5 gestures
 * - Pro override replaces the mapping
 * - free users cannot override the mapping
 * - left-handed mirror swaps swipeLeft and swipeRight
 */
import { DEFAULT_GESTURE_MAP, executeGesture, resolveGestureActionId, type GestureContext } from '../actions';

jest.mock('@/design/haptics', () => ({
  playSignature: jest.fn(),
}));

jest.mock('@/lib/analytics', () => ({
  track: jest.fn(),
}));

function makeCtx(): GestureContext {
  return {
    speak: jest.fn(),
    t: (k) => k,
    switchPanel: jest.fn(),
    triggerQuickFind: jest.fn(),
    triggerRegroup: jest.fn(),
    speakStatus: jest.fn(),
  };
}

describe('gesture actions & mapping', () => {
  it('resolves all 5 gestures via default map', () => {
    expect(resolveGestureActionId('doubleTap')).toBe(DEFAULT_GESTURE_MAP.doubleTap);
    expect(resolveGestureActionId('swipeUp')).toBe(DEFAULT_GESTURE_MAP.swipeUp);
    expect(resolveGestureActionId('swipeDown')).toBe(DEFAULT_GESTURE_MAP.swipeDown);
    expect(resolveGestureActionId('swipeLeft')).toBe(DEFAULT_GESTURE_MAP.swipeLeft);
    expect(resolveGestureActionId('swipeRight')).toBe(DEFAULT_GESTURE_MAP.swipeRight);
  });

  it('allows Pro users to override gesture mappings', () => {
    const action = resolveGestureActionId('swipeUp', {
      isPro: true,
      customMappings: { swipeUp: 'regroup' },
    });
    expect(action).toBe('regroup');
  });

  it('ignores custom mappings for free users', () => {
    const action = resolveGestureActionId('swipeUp', {
      isPro: false,
      customMappings: { swipeUp: 'regroup' },
    });
    expect(action).toBe('quickFind');
  });

  it('mirrors left and right swipes when leftHandedMirror is enabled', () => {
    expect(resolveGestureActionId('swipeLeft', { leftHandedMirror: true })).toBe('panelPrev');
    expect(resolveGestureActionId('swipeRight', { leftHandedMirror: true })).toBe('panelNext');
  });

  it('executes the resolved action and tracks analytics', () => {
    const ctx = makeCtx();
    const { track } = jest.requireMock('@/lib/analytics');

    executeGesture('doubleTap', ctx);
    expect(ctx.speakStatus).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('ridemode.gesture', {
      gesture: 'doubleTap',
      action: 'speakStatus',
    });
  });
});

