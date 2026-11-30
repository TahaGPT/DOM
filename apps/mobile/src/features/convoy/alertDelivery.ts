/** Says an engine alert out loud and shows it (F4.5): speech + haptic + banner/caption, in the rider's language. */
import type { AlertEvent } from '@dom/engine/convoy';
import { playSignature } from '@/design/haptics';
import type { AlertInput } from '@/features/ridemode/AlertLayer';
import { distanceWords } from './engineBridge';

type T = (k: string, o?: Record<string, unknown>) => string;

export type DeliveryDeps = {
  t: T;
  showAlert: (a: AlertInput) => string;
  speak: (text: string, priority: 'high' | 'normal') => void;
  /** "Only about me / Lead & Sweep / Everyone" and "voice on/off" decided by the caller */
  audible: boolean;
  haptic?: (name: 'gapAlert' | 'confirm') => void;
};

/** Text in the rider's language. Falls back to the engine's English if a translation is missing. */
export function alertText(e: AlertEvent, t: T): string {
  const params: Record<string, unknown> = { ...e.params };
  if (typeof e.params.gapM === 'number') params.distance = distanceWords(e.params.gapM, t);
  const out = t(e.textKey, params);
  return out === e.textKey ? e.text : out;
}

export function deliverAlert(e: AlertEvent, d: DeliveryDeps) {
  const text = alertText(e, d.t);
  const soft = e.priority === 'low';
  d.showAlert({ id: e.key, level: 'gap', text, speak: false, haptic: false, ttl: soft ? 4000 : 9000 });
  if (d.audible) d.speak(text, soft ? 'normal' : 'high');
  (d.haptic ?? ((n) => playSignature(n)))(soft ? 'confirm' : 'gapAlert');
}

export function pingText(kind: 'regroup' | 'regroup_cancel' | 'pulling_over', name: string, t: T): string {
  return t(`convoy.ping.${kind}`, { name: name || t('events.manage.rider') });
}
