/** The texts the rider sends themselves (F7.7). First person, because it goes from their own phone. */
import { config } from '@/lib/env';
import type { Destination } from './types';

/** The page the family opens. Empty when the live site address is not configured: the app never offers a dead link. */
export const beaconUrl = (token: string): string | null => (config.liveBaseUrl ? `${config.liveBaseUrl}/beacon.html?t=${encodeURIComponent(token)}` : null);

export function startMessage(dest: Destination | null, url: string): string {
  return dest ? `I'm sharing my ride to ${dest.label} with you. Follow along here: ${url}` : `I'm sharing my ride with you. Follow along here: ${url}`;
}

/** Used only when the server could not send the arrival text itself. Factual, like the server's. */
export function arrivedMessage(dest: Destination | null, at: Date = new Date()): string {
  const h = at.getHours();
  const time = `${h % 12 === 0 ? 12 : h % 12}:${String(at.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  return `DOM: I reached ${dest?.label ?? 'my destination'} safely at ${time} ✓`;
}
