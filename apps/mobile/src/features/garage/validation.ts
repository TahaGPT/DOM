/**
 * Validation helpers for garage bike form (F1.4).
 * Pure functions — no React, no Supabase — so they're trivially unit-testable.
 */

export type BikeFormValues = {
  make: string;
  model: string;
  year: string;        // string because it comes from TextInput
  fuelType: 'petrol' | 'ev';
  tankLitres: string;  // litres; only relevant when fuelType === 'petrol'
  rangeKm: string;     // km; only relevant when fuelType === 'ev'
  odometerKm: string;
  // "More details" (optional)
  engineCc: string;
  nickname: string;
  regNumber: string;
  colour: string;
};

export type BikeFormErrors = Partial<Record<keyof BikeFormValues, string>>;

export const YEAR_MIN = 1970;
export const YEAR_MAX = 2027;
export const TANK_MIN = 2;
export const TANK_MAX = 300;
export const RANGE_MIN = 1;
export const RANGE_MAX = 9999;

/** Validate the whole form; returns an error map (empty = valid). */
export function validateBikeForm(
  values: BikeFormValues,
  previousOdometerKm?: number,
): BikeFormErrors {
  const errors: BikeFormErrors = {};

  if (!values.make.trim()) {
    errors.make = 'Make is required.';
  }
  if (!values.model.trim()) {
    errors.model = 'Model is required.';
  }

  const year = parseInt(values.year, 10);
  if (!values.year.trim() || isNaN(year)) {
    errors.year = 'Year is required.';
  } else if (year < YEAR_MIN || year > YEAR_MAX) {
    errors.year = `Year must be between ${YEAR_MIN} and ${YEAR_MAX}.`;
  }

  if (values.fuelType === 'petrol') {
    const tank = parseFloat(values.tankLitres);
    if (values.tankLitres.trim() && (isNaN(tank) || tank < TANK_MIN || tank > TANK_MAX)) {
      errors.tankLitres = `Tank must be between ${TANK_MIN} and ${TANK_MAX} litres.`;
    }
  } else {
    const range = parseFloat(values.rangeKm);
    if (values.rangeKm.trim() && (isNaN(range) || range < RANGE_MIN || range > RANGE_MAX)) {
      errors.rangeKm = `Range must be between ${RANGE_MIN} and ${RANGE_MAX} km.`;
    }
  }

  const odo = parseFloat(values.odometerKm);
  if (values.odometerKm.trim() && isNaN(odo)) {
    errors.odometerKm = 'Enter a valid odometer reading.';
  } else if (previousOdometerKm !== undefined && !isNaN(odo) && odo < previousOdometerKm) {
    errors.odometerKm = `Odometer can't be lower than your last reading (${previousOdometerKm.toLocaleString()} km).`;
  }

  return errors;
}

/** Check if a form is valid (no errors). */
export function isFormValid(errors: BikeFormErrors): boolean {
  return Object.keys(errors).length === 0;
}

/** Convert raw form values to the numbers expected by the API. */
export function parseFormNumbers(values: BikeFormValues): {
  year: number;
  tankLitres: number | null;
  rangeKm: number | null;
  odometerKm: number;
  engineCc: number | null;
} {
  return {
    year: parseInt(values.year, 10),
    tankLitres:
      values.fuelType === 'petrol' && values.tankLitres.trim()
        ? parseFloat(values.tankLitres)
        : null,
    rangeKm:
      values.fuelType === 'ev' && values.rangeKm.trim()
        ? parseFloat(values.rangeKm)
        : null,
    odometerKm: values.odometerKm.trim() ? parseFloat(values.odometerKm) : 0,
    engineCc: values.engineCc.trim() ? parseInt(values.engineCc, 10) : null,
  };
}

