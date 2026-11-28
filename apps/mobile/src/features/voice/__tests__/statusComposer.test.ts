/**
 * statusComposer.test.ts (F2.4 §9)
 *
 * Tests solo vs group output, ≤ 18-word budget enforcement (drops distance when long),
 * and Urdu template.
 */
import { composeSpokenStatus } from '../statusComposer';

function countWords(s: string) {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

describe('composeSpokenStatus', () => {
  it('composes concise solo status with speed and distance', () => {
    const out = composeSpokenStatus({
      speedKmh: 62,
      distanceKm: 48.3,
      mode: 'solo',
    });
    expect(out).toBe('62 kilometres an hour. Distance 48.3 kilometres.');
    expect(countWords(out)).toBeLessThanOrEqual(18);
  });

  it('includes group gap ahead in metres when in group mode', () => {
    const out = composeSpokenStatus({
      speedKmh: 55,
      distanceKm: 12.4,
      mode: 'group',
      groupGapM: 400,
    });
    expect(out).toContain('55 kilometres an hour.');
    expect(out).toContain('Group 400 metres ahead.');
    expect(countWords(out)).toBeLessThanOrEqual(18);
  });

  it('drops low-priority distance chunk when hazard + group exceed 18 words', () => {
    const out = composeSpokenStatus({
      speedKmh: 70,
      distanceKm: 48.3,
      mode: 'group',
      groupGapM: -1400,
      hazardAhead: true,
    });
    expect(out).toContain('70 kilometres an hour.');
    expect(out).toContain('Group 1.4 kilometres behind.');
    expect(out).toContain('Hazard ahead.');
    expect(countWords(out)).toBeLessThanOrEqual(18);
  });

  it('supports Urdu status template', () => {
    const out = composeSpokenStatus({
      speedKmh: 60,
      distanceKm: 15.0,
      mode: 'group',
      groupGapM: 500,
      language: 'ur',
    });
    expect(out).toContain('رفتار 60 کلومیٹر فی گھنٹہ۔');
    expect(out).toContain('گروپ 500 میٹر آگے ہے۔');
    expect(out).toContain('فاصلہ 15.0 کلومیٹر۔');
  });
});

