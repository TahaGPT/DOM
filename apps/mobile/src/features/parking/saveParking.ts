import { locationHub } from '@/sim/sensors';
import { saveParking, type ParkingSpot } from './store';

/** One tap: save the bike's position from the latest GPS fix. null = no fix yet. */
export function saveParkingHere(): ParkingSpot | null {
  const fix = locationHub.snapshot().latest;
  if (!fix) return null;
  return saveParking({ lat: fix.lat, lng: fix.lng, acc: fix.acc });
}
