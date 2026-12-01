/**
 * Localized SOS SMS & follow-up message templates (F3.2).
 * Kept concise so English messages stay <= 2 GSM-7 SMS segments (<= 306 chars).
 */
import { IS_PROD, emergencyNumber } from '@/lib/env';

export type MessageLanguage = 'en' | 'ur';

export function buildMapLink(lat: number | null, lng: number | null): string {
  if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return '(location unavailable)';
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
  // riders who signed in with email or Google may have no number: ask people to call, without a blank number
  const phone = params.phone.trim();
  const reach = phone ? `Call ${safeName}: ${phone}.` : `Call ${safeName} now.`;
  // Test builds never tell a real person to call 1122: they name the test number, or leave the sentence out.
  const emerg = params.emergencyNum ?? emergencyNumber('rescue').number;
  const pre = IS_PROD ? '' : '[TEST] ';

  if (params.language === 'ur') {
    const call = emerg ? ` Rabta na ho to ${emerg} par call karein.` : '';
    return `${pre}DOM ALERT: ${safeName} ka ${safePlace} ke qareeb hadsa ho sakta hai. Location: ${params.link} . ${reach}${call}`;
  }
  const call = emerg ? ` If you can't reach them, call ${emerg}.` : '';
  return `${pre}DOM ALERT: ${safeName} may have crashed near ${safePlace}. Location: ${params.link} . ${reach}${call}`;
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

