/**
 * Validation unit tests for F1.4 garage (validation.test.ts).
 * Pure functions — no React, no Supabase.
 */
import { validateBikeForm, parseFormNumbers, YEAR_MIN, YEAR_MAX } from '../validation';
import type { BikeFormValues } from '../validation';

const BASE: BikeFormValues = {
  make: 'Honda',
  model: 'CG 125',
  year: '2021',
  fuelType: 'petrol',
  tankLitres: '9',
  rangeKm: '',
  odometerKm: '5000',
  engineCc: '',
  nickname: '',
  regNumber: '',
  colour: '',
};

describe('validateBikeForm — year bounds', () => {
  it('accepts the minimum year', () => {
    const errors = validateBikeForm({ ...BASE, year: String(YEAR_MIN) });
    expect(errors.year).toBeUndefined();
  });

  it('accepts the maximum year', () => {
    const errors = validateBikeForm({ ...BASE, year: String(YEAR_MAX) });
    expect(errors.year).toBeUndefined();
  });

  it('rejects a year below the minimum', () => {
    const errors = validateBikeForm({ ...BASE, year: String(YEAR_MIN - 1) });
    expect(errors.year).toMatch(/1970/);
  });

  it('rejects a year above the maximum', () => {
    const errors = validateBikeForm({ ...BASE, year: String(YEAR_MAX + 1) });
    expect(errors.year).toMatch(/2027/);
  });

  it('rejects a non-numeric year', () => {
    const errors = validateBikeForm({ ...BASE, year: 'abc' });
    expect(errors.year).toBeDefined();
  });
});

describe('validateBikeForm — odometer monotonic increase', () => {
  it('accepts an equal odometer (re-entry same value)', () => {
    const errors = validateBikeForm({ ...BASE, odometerKm: '5000' }, 5000);
    expect(errors.odometerKm).toBeUndefined();
  });

  it('accepts a higher odometer', () => {
    const errors = validateBikeForm({ ...BASE, odometerKm: '5001' }, 5000);
    expect(errors.odometerKm).toBeUndefined();
  });

  it('rejects an odometer lower than the previous reading', () => {
    const errors = validateBikeForm({ ...BASE, odometerKm: '4999' }, 5000);
    expect(errors.odometerKm).toMatch(/5,000/);
  });

  it('shows the previous reading in the error message', () => {
    const errors = validateBikeForm({ ...BASE, odometerKm: '100' }, 12843);
    expect(errors.odometerKm).toMatch(/12,843/);
  });
});

describe('validateBikeForm — tank (petrol)', () => {
  it('accepts a valid tank size', () => {
    const errors = validateBikeForm({ ...BASE, tankLitres: '12' });
    expect(errors.tankLitres).toBeUndefined();
  });

  it('rejects a tank below 2 L', () => {
    const errors = validateBikeForm({ ...BASE, tankLitres: '1' });
    expect(errors.tankLitres).toMatch(/2/);
  });

  it('rejects a tank above 300 L', () => {
    const errors = validateBikeForm({ ...BASE, tankLitres: '301' });
    expect(errors.tankLitres).toMatch(/300/);
  });

  it('ignores tank validation for EV', () => {
    const errors = validateBikeForm({ ...BASE, fuelType: 'ev', tankLitres: '1', rangeKm: '100' });
    expect(errors.tankLitres).toBeUndefined();
  });
});

describe('validateBikeForm — make and model required', () => {
  it('requires make', () => {
    const errors = validateBikeForm({ ...BASE, make: '' });
    expect(errors.make).toBeDefined();
  });

  it('requires model', () => {
    const errors = validateBikeForm({ ...BASE, model: '' });
    expect(errors.model).toBeDefined();
  });
});

describe('parseFormNumbers', () => {
  it('returns null tankLitres for EV', () => {
    const result = parseFormNumbers({ ...BASE, fuelType: 'ev', rangeKm: '80' });
    expect(result.tankLitres).toBeNull();
    expect(result.rangeKm).toBe(80);
  });

  it('returns null rangeKm for petrol', () => {
    const result = parseFormNumbers({ ...BASE, fuelType: 'petrol', tankLitres: '9' });
    expect(result.rangeKm).toBeNull();
    expect(result.tankLitres).toBe(9);
  });

  it('defaults odometerKm to 0 when empty', () => {
    const result = parseFormNumbers({ ...BASE, odometerKm: '' });
    expect(result.odometerKm).toBe(0);
  });
});

