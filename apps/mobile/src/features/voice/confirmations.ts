/**
 * Voice confirmations for consequential commands (F2.4).
 *
 * Commands like SOS or Stop Ride require an explicit spoken "yes, send" / "yes"
 * within 5 seconds; silence or "cancel" aborts safely.
 */
import { parseVoiceCommand } from './grammar';

export type ConsequentialAction = 'sos' | 'stop_ride';

export const CONFIRM_TIMEOUT_MS = 5000;

export type ConfirmationDeps = {
  speak: (text: string) => void;
  onConfirm: (action: ConsequentialAction) => void;
  onCancel?: () => void;
  t: (key: string) => string;
};

export function createConfirmationController(deps: ConfirmationDeps) {
  let pendingAction: ConsequentialAction | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clear = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    pendingAction = null;
  };

  return {
    getPending: () => pendingAction,

    request(action: ConsequentialAction) {
      clear();
      pendingAction = action;
      const promptKey =
        action === 'sos' ? 'voice.confirmSosPrompt' : 'voice.confirmStopPrompt';
      deps.speak(deps.t(promptKey));

      timer = setTimeout(() => {
        if (!pendingAction) return;
        clear();
        deps.speak(deps.t('voice.cancelled'));
        deps.onCancel?.();
      }, CONFIRM_TIMEOUT_MS);
    },

    handleUtterance(phrase: string): boolean {
      if (!pendingAction) return false;
      const parsed = parseVoiceCommand(phrase);
      if (parsed.intent === 'confirm_yes') {
        const action = pendingAction;
        clear();
        deps.onConfirm(action);
        return true;
      }
      if (parsed.intent === 'cancel') {
        clear();
        deps.speak(deps.t('voice.cancelled'));
        deps.onCancel?.();
        return true;
      }
      return false;
    },

    dispose() {
      clear();
    },
  };
}

