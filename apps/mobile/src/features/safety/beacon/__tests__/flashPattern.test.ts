import {
  AUTO_DIM_MS,
  FLASH_PERIOD_MS,
  GET_SAFE_CHECKLIST,
  MAX_FLASH_HZ,
  buildFlashPattern,
  computeFlashHz,
  formatBatteryLine,
  isAutoDimmed,
} from '../flashPattern';

describe('flashPattern', () => {
  it('never exceeds 3 Hz (WCAG 2.3.1)', () => {
    const hz = computeFlashHz(FLASH_PERIOD_MS);
    expect(hz).toBeLessThanOrEqual(MAX_FLASH_HZ);
    expect(hz).toBeGreaterThan(0);

    const steps = buildFlashPattern(false);
    const totalMs = steps.reduce((sum, s) => sum + s.durationMs, 0);
    expect(computeFlashHz(totalMs)).toBeLessThanOrEqual(3);
  });

  it('builds steady single-phase pattern when steady=true', () => {
    const steps = buildFlashPattern(true);
    expect(steps).toHaveLength(1);
    expect(steps[0]?.phase).toBe('steady');
  });

  it('has 4 get-safe checklist items', () => {
    expect(GET_SAFE_CHECKLIST).toHaveLength(4);
    expect(GET_SAFE_CHECKLIST).toEqual([
      'offCarriageway',
      'checkPillion',
      'hazardLights',
      'behindBarrier',
    ]);
  });

  it('triggers auto-dim at 20 minutes', () => {
    expect(isAutoDimmed(0, AUTO_DIM_MS - 1)).toBe(false);
    expect(isAutoDimmed(0, AUTO_DIM_MS)).toBe(true);
  });

  it('formats battery indicator line', () => {
    expect(formatBatteryLine(46, 20)).toBe('Battery 46% · dims in 20 min');
    expect(formatBatteryLine(null, 20)).toBe('Dims in 20 min');
  });
});

