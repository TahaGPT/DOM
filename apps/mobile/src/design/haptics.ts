/**
 * Haptics (F0.3). Plain feedback + the four DOM SIGNATURES, so riders learn to tell events apart by feel alone
 * (gloves, helmet, eyes on the road — HCI_GUIDE §3/§4):
 *   confirm   1 short   — an action you made worked
 *   groupPing 2 short   — someone in your group pinged (regroup, pulling over)
 *   gapAlert  2 long    — you / a rider fell behind or got ahead (F4.5)
 *   crash     continuous until stopped — crash countdown (F3.2)
 * Haptics never carry meaning alone: every signature is paired with sound/speech and on-screen text.
 */
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const enabled = Platform.OS !== 'web';
const safe = (p: Promise<unknown> | void) => {
  if (p && typeof (p as Promise<unknown>).catch === 'function') (p as Promise<unknown>).catch(() => {});
};

export const haptic = {
  light: () => enabled && safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  medium: () => enabled && safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  heavy: () => enabled && safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  success: () => enabled && safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => enabled && safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => enabled && safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};

export type Signature = 'confirm' | 'groupPing' | 'gapAlert' | 'crash';

/** Pulse schedule (ms offsets) for each finite signature — exported so tests and docs stay in sync. */
export const SIGNATURES: Record<Exclude<Signature, 'crash'>, { at: number; kind: 'light' | 'heavy' }[]> = {
  confirm: [{ at: 0, kind: 'light' }],
  groupPing: [{ at: 0, kind: 'light' }, { at: 160, kind: 'light' }],
  gapAlert: [{ at: 0, kind: 'heavy' }, { at: 450, kind: 'heavy' }],
};
export const CRASH_INTERVAL_MS = 400;

/** Plays a signature. Returns a stop function (needed for `crash`, harmless for the others). */
export function playSignature(sig: Signature): () => void {
  if (sig === 'crash') {
    haptic.heavy();
    const id = setInterval(() => haptic.heavy(), CRASH_INTERVAL_MS);
    return () => clearInterval(id);
  }
  const timers = SIGNATURES[sig].map((p) => setTimeout(() => haptic[p.kind](), p.at));
  return () => timers.forEach(clearTimeout);
}
