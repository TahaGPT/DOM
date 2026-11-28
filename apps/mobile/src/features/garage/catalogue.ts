/**
 * Curated Pakistani motorcycle & EV catalogue for F1.4 garage (≥ 40 models).
 * Reuses the BikePreset type from onboarding; this is the authoritative source.
 * Makes are sorted alphabetically; models within each make are sorted by popularity.
 */
export type BikePreset = {
  make: string;
  model: string;
  fuelType: 'petrol' | 'ev';
  /** litres for petrol; km range for EV */
  defaultCapacity: string;
  engineCc?: number;
};

export const BIKE_CATALOGUE: readonly BikePreset[] = [
  // ── Benelli ─────────────────────────────────────────────────────────────
  { make: 'Benelli', model: 'TNT 150i',    fuelType: 'petrol', defaultCapacity: '13.5', engineCc: 150 },
  { make: 'Benelli', model: 'Leoncino 250',fuelType: 'petrol', defaultCapacity: '15',   engineCc: 249 },

  // ── Evee ────────────────────────────────────────────────────────────────
  { make: 'Evee',    model: 'C1 Air',      fuelType: 'ev',     defaultCapacity: '85' },

  // ── Hi Speed ────────────────────────────────────────────────────────────
  { make: 'Hi Speed', model: 'SR 70',      fuelType: 'petrol', defaultCapacity: '8.5',  engineCc: 70 },
  { make: 'Hi Speed', model: 'SR 125',     fuelType: 'petrol', defaultCapacity: '12',   engineCc: 125 },

  // ── Honda ───────────────────────────────────────────────────────────────
  { make: 'Honda',   model: 'CD 70',       fuelType: 'petrol', defaultCapacity: '8.5',  engineCc: 70 },
  { make: 'Honda',   model: 'CD 70 Dream', fuelType: 'petrol', defaultCapacity: '8.5',  engineCc: 70 },
  { make: 'Honda',   model: 'CG 125',      fuelType: 'petrol', defaultCapacity: '9.2',  engineCc: 125 },
  { make: 'Honda',   model: 'CG 125S Gold',fuelType: 'petrol', defaultCapacity: '9.2',  engineCc: 125 },
  { make: 'Honda',   model: 'Pridor',      fuelType: 'petrol', defaultCapacity: '9.7',  engineCc: 100 },
  { make: 'Honda',   model: 'CB 125F',     fuelType: 'petrol', defaultCapacity: '12.3', engineCc: 125 },
  { make: 'Honda',   model: 'CB 150F',     fuelType: 'petrol', defaultCapacity: '13',   engineCc: 150 },
  { make: 'Honda',   model: 'CB 150R',     fuelType: 'petrol', defaultCapacity: '12',   engineCc: 150 },
  { make: 'Honda',   model: 'CB 300R',     fuelType: 'petrol', defaultCapacity: '10',   engineCc: 286 },
  { make: 'Honda',   model: 'Ravi Storm',  fuelType: 'petrol', defaultCapacity: '8.5',  engineCc: 70 },

  // ── Jolta ───────────────────────────────────────────────────────────────
  { make: 'Jolta',   model: 'JE-70L',      fuelType: 'ev',     defaultCapacity: '80' },
  { make: 'Jolta',   model: 'JE-100L',     fuelType: 'ev',     defaultCapacity: '100' },

  // ── Kawasaki ────────────────────────────────────────────────────────────
  { make: 'Kawasaki', model: 'Ninja 250',  fuelType: 'petrol', defaultCapacity: '17',   engineCc: 249 },
  { make: 'Kawasaki', model: 'Ninja 400',  fuelType: 'petrol', defaultCapacity: '14',   engineCc: 399 },

  // ── Lifan ───────────────────────────────────────────────────────────────
  { make: 'Lifan',   model: 'KPR 165R',    fuelType: 'petrol', defaultCapacity: '15',   engineCc: 165 },

  // ── Metro ───────────────────────────────────────────────────────────────
  { make: 'Metro',   model: 'E8S Pro',     fuelType: 'ev',     defaultCapacity: '95' },
  { make: 'Metro',   model: 'E7 Plus',     fuelType: 'ev',     defaultCapacity: '80' },

  // ── Ravi ────────────────────────────────────────────────────────────────
  { make: 'Ravi',    model: 'Wolf 70',     fuelType: 'petrol', defaultCapacity: '8',    engineCc: 70 },
  { make: 'Ravi',    model: 'Racer 150',   fuelType: 'petrol', defaultCapacity: '13',   engineCc: 150 },

  // ── Road Prince ─────────────────────────────────────────────────────────
  { make: 'Road Prince', model: 'RP 70',   fuelType: 'petrol', defaultCapacity: '8.5',  engineCc: 70 },
  { make: 'Road Prince', model: 'RP 125',  fuelType: 'petrol', defaultCapacity: '12',   engineCc: 125 },

  // ── Suzuki ──────────────────────────────────────────────────────────────
  { make: 'Suzuki',  model: 'GD 110S',     fuelType: 'petrol', defaultCapacity: '9',    engineCc: 110 },
  { make: 'Suzuki',  model: 'GS 150',      fuelType: 'petrol', defaultCapacity: '12',   engineCc: 150 },
  { make: 'Suzuki',  model: 'GS 150SE',    fuelType: 'petrol', defaultCapacity: '12',   engineCc: 150 },
  { make: 'Suzuki',  model: 'GR 150',      fuelType: 'petrol', defaultCapacity: '12.5', engineCc: 150 },
  { make: 'Suzuki',  model: 'GSX 125',     fuelType: 'petrol', defaultCapacity: '14',   engineCc: 125 },
  { make: 'Suzuki',  model: 'Gixxer 150',  fuelType: 'petrol', defaultCapacity: '12',   engineCc: 155 },

  // ── United ──────────────────────────────────────────────────────────────
  { make: 'United',  model: 'US 70',       fuelType: 'petrol', defaultCapacity: '8.5',  engineCc: 70 },
  { make: 'United',  model: 'US 100',      fuelType: 'petrol', defaultCapacity: '9',    engineCc: 100 },
  { make: 'United',  model: 'US 125',      fuelType: 'petrol', defaultCapacity: '12',   engineCc: 125 },
  { make: 'United',  model: 'Bravo 70',    fuelType: 'petrol', defaultCapacity: '8.5',  engineCc: 70 },

  // ── Vlektra ─────────────────────────────────────────────────────────────
  { make: 'Vlektra', model: 'Retro',       fuelType: 'ev',     defaultCapacity: '90' },
  { make: 'Vlektra', model: 'Eagle',       fuelType: 'ev',     defaultCapacity: '110' },

  // ── Yadea ───────────────────────────────────────────────────────────────
  { make: 'Yadea',   model: 'T5',          fuelType: 'ev',     defaultCapacity: '100' },
  { make: 'Yadea',   model: 'G5',          fuelType: 'ev',     defaultCapacity: '120' },

  // ── Yamaha ──────────────────────────────────────────────────────────────
  { make: 'Yamaha',  model: 'YBR 125',     fuelType: 'petrol', defaultCapacity: '13',   engineCc: 125 },
  { make: 'Yamaha',  model: 'YBR 125G',    fuelType: 'petrol', defaultCapacity: '13',   engineCc: 125 },
  { make: 'Yamaha',  model: 'YB 125Z',     fuelType: 'petrol', defaultCapacity: '13',   engineCc: 125 },
  { make: 'Yamaha',  model: 'YB 125Z-DX',  fuelType: 'petrol', defaultCapacity: '13',   engineCc: 125 },
  { make: 'Yamaha',  model: 'FZ-S V3',     fuelType: 'petrol', defaultCapacity: '12',   engineCc: 149 },
  { make: 'Yamaha',  model: 'MT-15',       fuelType: 'petrol', defaultCapacity: '10',   engineCc: 155 },
];

/** All unique makes in the catalogue, sorted alphabetically. */
export const CATALOGUE_MAKES: readonly string[] = Array.from(
  new Set(BIKE_CATALOGUE.map((b) => b.make)),
).sort();

/** Models for a given make. */
export function modelsForMake(make: string): readonly BikePreset[] {
  return BIKE_CATALOGUE.filter((b) => b.make === make);
}

/** Lookup a preset by make+model (returns undefined if not found). */
export function lookupPreset(make: string, model: string): BikePreset | undefined {
  return BIKE_CATALOGUE.find((b) => b.make === make && b.model === model);
}

