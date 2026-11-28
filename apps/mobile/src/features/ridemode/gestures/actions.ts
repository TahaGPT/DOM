/**
 * Gesture action registry & mapping resolver (F2.3).
 *
 * Maps the 5 RideMode gestures to concrete actions.
 * Free riders use DEFAULT_GESTURE_MAP; Pro riders can override via customMappings.
 */
import { playSignature, type Signature } from '@/design/haptics';
import { track } from '@/lib/analytics';
import type { GestureId } from './thresholds';

export type ActionId = 'speakStatus' | 'quickFind' | 'regroup' | 'panelPrev' | 'panelNext';

export type GestureContext = {
  speak: (text: string) => void;
  t: (key: string, opts?: Record<string, string | number>) => string;
  switchPanel: (delta: -1 | 1) => void;
  triggerQuickFind: () => void;
  triggerRegroup: () => void;
  speakStatus: () => void;
};

export type GestureAction = {
  id: ActionId;
  labelKey: string;
  hapticSig: Signature;
  run: (ctx: GestureContext) => void;
};

export const GESTURE_ACTIONS: Record<ActionId, GestureAction> = {
  speakStatus: {
    id: 'speakStatus',
    labelKey: 'gestures.actions.speakStatus',
    hapticSig: 'confirm',
    run: (ctx) => {
      playSignature('confirm');
      ctx.speakStatus();
    },
  },
  quickFind: {
    id: 'quickFind',
    labelKey: 'gestures.actions.quickFind',
    hapticSig: 'confirm',
    run: (ctx) => {
      ctx.triggerQuickFind();
    },
  },
  regroup: {
    id: 'regroup',
    labelKey: 'gestures.actions.regroup',
    hapticSig: 'groupPing',
    run: (ctx) => {
      ctx.triggerRegroup();
    },
  },
  panelPrev: {
    id: 'panelPrev',
    labelKey: 'gestures.actions.panelPrev',
    hapticSig: 'confirm',
    run: (ctx) => {
      playSignature('confirm');
      ctx.switchPanel(-1);
    },
  },
  panelNext: {
    id: 'panelNext',
    labelKey: 'gestures.actions.panelNext',
    hapticSig: 'confirm',
    run: (ctx) => {
      playSignature('confirm');
      ctx.switchPanel(1);
    },
  },
};

export const DEFAULT_GESTURE_MAP: Record<GestureId, ActionId> = {
  doubleTap: 'speakStatus',
  swipeUp: 'quickFind',
  swipeDown: 'regroup',
  swipeLeft: 'panelNext',
  swipeRight: 'panelPrev',
};

export type ResolveMappingOptions = {
  isPro?: boolean;
  customMappings?: Partial<Record<GestureId, ActionId>>;
  leftHandedMirror?: boolean;
};

/**
 * Resolves a gesture to its ActionId.
 * Left-handed mirror swaps swipeLeft ↔ swipeRight.
 * Custom mappings only apply when `isPro === true`.
 */
export function resolveGestureActionId(
  gesture: GestureId,
  opts: ResolveMappingOptions = {},
): ActionId {
  let effective = gesture;
  if (opts.leftHandedMirror) {
    if (gesture === 'swipeLeft') effective = 'swipeRight';
    else if (gesture === 'swipeRight') effective = 'swipeLeft';
  }
  if (opts.isPro && opts.customMappings?.[effective]) {
    return opts.customMappings[effective]!;
  }
  return DEFAULT_GESTURE_MAP[effective];
}

export function executeGesture(
  gesture: GestureId,
  ctx: GestureContext,
  opts: ResolveMappingOptions = {},
): ActionId {
  const actionId = resolveGestureActionId(gesture, opts);
  track('ridemode.gesture', { gesture, action: actionId });
  GESTURE_ACTIONS[actionId].run(ctx);
  return actionId;
}

