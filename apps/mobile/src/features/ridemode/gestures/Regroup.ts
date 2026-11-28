/**
 * Regroup ping & 5 s undo controller (F2.3).
 *
 * HCI: Error-tolerant design (Lecture 04) — swipe down sends a group regroup ping
 * and opens a 5 s undo window. Solo rides speak "Not in a group ride" and do nothing.
 */

export type RegroupPayload = { kind: 'regroup' } | { kind: 'regroup_cancel' };

export type RegroupDeps = {
  isGroupRide: () => boolean;
  sendBroadcast: (payload: RegroupPayload) => void;
  playGroupPingHaptic: () => void;
  speak: (text: string) => void;
  onUndoStateChange?: (active: boolean) => void;
  t: (key: string) => string;
};

export const REGROUP_UNDO_MS = 5000;

export function createRegroupController(deps: RegroupDeps) {
  let undoOpen = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const closeUndo = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    undoOpen = false;
    deps.onUndoStateChange?.(false);
  };

  return {
    isUndoOpen: () => undoOpen,

    send(): boolean {
      if (!deps.isGroupRide()) {
        deps.speak(deps.t('gestures.notInGroup'));
        return false;
      }

      deps.sendBroadcast({ kind: 'regroup' });
      deps.playGroupPingHaptic();
      deps.speak(deps.t('gestures.regroupSent'));

      if (timer) clearTimeout(timer);
      undoOpen = true;
      deps.onUndoStateChange?.(true);

      timer = setTimeout(() => {
        closeUndo();
      }, REGROUP_UNDO_MS);

      return true;
    },

    undo(): boolean {
      if (!undoOpen) return false;
      closeUndo();
      deps.sendBroadcast({ kind: 'regroup_cancel' });
      deps.speak(deps.t('gestures.regroupCancelled'));
      return true;
    },

    dispose() {
      if (timer) clearTimeout(timer);
      timer = null;
      undoOpen = false;
    },
  };
}

