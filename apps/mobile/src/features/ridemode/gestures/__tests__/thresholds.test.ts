/**
 * thresholds.test.ts (F2.3 §9)
 *
 * Classifies synthetic touch paths:
 * - 45% up fast -> swipeUp
 * - 30% -> null
 * - diagonal 45 deg -> null
 * - slow swipe -> null
 * - edge margin (< 24 dp) -> null
 * - gloves sensitivity lowers threshold (35% / 600 px/s)
 */
import { classifyPanGesture } from '../thresholds';

const SCREEN = { width: 400, height: 800 };

describe('classifyPanGesture', () => {
  it('classifies a 45% fast upward swipe as swipeUp', () => {
    const res = classifyPanGesture({
      ...SCREEN,
      startX: 200,
      dx: 10,
      dy: -360, // 45% of 800
      vx: 0,
      vy: -1200,
    });
    expect(res).toBe('swipeUp');
  });

  it('classifies a 45% fast downward swipe as swipeDown', () => {
    const res = classifyPanGesture({
      ...SCREEN,
      startX: 200,
      dx: 0,
      dy: 360,
      vx: 0,
      vy: 1000,
    });
    expect(res).toBe('swipeDown');
  });

  it('classifies horizontal fast swipes as swipeLeft / swipeRight', () => {
    expect(
      classifyPanGesture({ ...SCREEN, startX: 200, dx: -200, dy: 0, vx: -1000, vy: 0 }),
    ).toBe('swipeLeft');
    expect(
      classifyPanGesture({ ...SCREEN, startX: 200, dx: 200, dy: 0, vx: 1000, vy: 0 }),
    ).toBe('swipeRight');
  });

  it('rejects short swipes (< 40% in standard mode)', () => {
    const res = classifyPanGesture({
      ...SCREEN,
      startX: 200,
      dx: 0,
      dy: -240, // 30% of 800
      vx: 0,
      vy: -1200,
    });
    expect(res).toBeNull();
  });

  it('rejects diagonal 45° swipes (> 30° off-axis)', () => {
    const res = classifyPanGesture({
      ...SCREEN,
      startX: 200,
      dx: 360,
      dy: -360,
      vx: 1000,
      vy: -1000,
    });
    expect(res).toBeNull();
  });

  it('rejects slow swipes (< 800 px/s in standard mode)', () => {
    const res = classifyPanGesture({
      ...SCREEN,
      startX: 200,
      dx: 0,
      dy: -400,
      vx: 0,
      vy: -400,
    });
    expect(res).toBeNull();
  });

  it('rejects swipes starting within 24 dp of screen edge', () => {
    expect(
      classifyPanGesture({ ...SCREEN, startX: 10, dx: 200, dy: 0, vx: 1000, vy: 0 }),
    ).toBeNull();
    expect(
      classifyPanGesture({ ...SCREEN, startX: 390, dx: -200, dy: 0, vx: -1000, vy: 0 }),
    ).toBeNull();
  });

  it('accepts 36% / 650 px/s in gloves mode', () => {
    const res = classifyPanGesture({
      ...SCREEN,
      startX: 200,
      dx: 0,
      dy: -288, // 36% of 800
      vx: 0,
      vy: -650,
      sensitivity: 'gloves',
    });
    expect(res).toBe('swipeUp');
  });
});

