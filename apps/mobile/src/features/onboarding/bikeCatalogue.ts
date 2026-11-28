/**
 * Curated Pakistani motorcycle & EV catalogue for onboarding bike autocomplete (F1.3 / F1.4).
 */
export type BikePreset = {
  make: string;
  model: string;
  fuelType: 'petrol' | 'ev';
  defaultCapacity: string; // litres for petrol, km range for EV
};

export const BIKE_CATALOGUE: readonly BikePreset[] = [
  { make: 'Honda', model: 'CD 70', fuelType: 'petrol', defaultCapacity: '8.5' },
  { make: 'Honda', model: 'CG 125', fuelType: 'petrol', defaultCapacity: '9.2' },
  { make: 'Honda', model: 'CG 125S Gold', fuelType: 'petrol', defaultCapacity: '9.2' },
  { make: 'Honda', model: 'Pridor', fuelType: 'petrol', defaultCapacity: '9.7' },
  { make: 'Honda', model: 'CB 125F', fuelType: 'petrol', defaultCapacity: '12.3' },
  { make: 'Honda', model: 'CB 150F', fuelType: 'petrol', defaultCapacity: '13' },
  { make: 'Yamaha', model: 'YBR 125', fuelType: 'petrol', defaultCapacity: '13' },
  { make: 'Yamaha', model: 'YBR 125G', fuelType: 'petrol', defaultCapacity: '13' },
  { make: 'Yamaha', model: 'YB 125Z', fuelType: 'petrol', defaultCapacity: '13' },
  { make: 'Suzuki', model: 'GD 110S', fuelType: 'petrol', defaultCapacity: '9' },
  { make: 'Suzuki', model: 'GS 150', fuelType: 'petrol', defaultCapacity: '12' },
  { make: 'Suzuki', model: 'GR 150', fuelType: 'petrol', defaultCapacity: '12.5' },
  { make: 'Suzuki', model: 'GSX 125', fuelType: 'petrol', defaultCapacity: '14' },
  { make: 'Benelli', model: 'TNT 150i', fuelType: 'petrol', defaultCapacity: '13.5' },
  { make: 'United', model: 'US 70', fuelType: 'petrol', defaultCapacity: '8.5' },
  { make: 'Road Prince', model: 'RP 70', fuelType: 'petrol', defaultCapacity: '8.5' },
  { make: 'Hi Speed', model: 'SR 70', fuelType: 'petrol', defaultCapacity: '8.5' },
  { make: 'Jolta', model: 'JE-70L', fuelType: 'ev', defaultCapacity: '80' },
  { make: 'Yadea', model: 'T5', fuelType: 'ev', defaultCapacity: '100' },
  { make: 'Metro', model: 'E8S Pro', fuelType: 'ev', defaultCapacity: '95' },
  { make: 'Vlektra', model: 'Retro', fuelType: 'ev', defaultCapacity: '90' },
  { make: 'Evee', model: 'C1 Air', fuelType: 'ev', defaultCapacity: '85' },
];

