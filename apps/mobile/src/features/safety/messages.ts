/**
 * Localized SOS SMS & follow-up message templates (F3.2).
 * Kept concise so English messages stay <= 2 GSM-7 SMS segments (<= 306 chars).
 */
import { emergencyNumber } from '@/lib/env';

export type MessageLanguage = 'en' | 'ur';

export function buildMapLink(lat: number | null, lng: number | null): string {
  if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return 'https://dom.app';
  }
  return `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}`;
}

export function buildSosSmsText(params: {
  language: MessageLanguage;
  name: string;
  place: string;
  link: string;
  phone: string;
  emergencyNum?: string;
}): string {
  const safeName = params.name.trim() || 'Rider';
  const safePlace = params.place.trim() || 'their route';
  const safePhone = params.phone.trim() || '-';
  const emerg = params.emergencyNum ?? emergencyNumber('rescue').number ?? '1122';

  if (params.language === 'ur') {
    return `DOM ALERT: ${safeName} ka ${safePlace} ke qareeb hadsa ho sakta hai. Live location: ${params.link} . Call ${safeName}: ${safePhone}. Rabta na ho to ${emerg} par call karein.`;
  }
  return `DOM ALERT: ${safeName} may have crashed near ${safePlace}. Live location: ${params.link} . Call ${safeName}: ${safePhone}. If you can't reach them, call ${emerg}.`;
}

export function buildSafeFollowupText(params: {
  language: MessageLanguage;
  name: string;
  timeLabel: string;
}): string {
  const safeName = params.name.trim() || 'Rider';
  if (params.language === 'ur') {
    return `DOM UPDATE: ${safeName} ne ${params.timeLabel} par khud ko mehfooz mark kar diya hai.`;
  }
  return `DOM UPDATE: ${safeName} marked themselves safe at ${params.timeLabel}. False alarm / all OK now.`;
}

