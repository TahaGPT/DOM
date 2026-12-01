/**
 * Sending a quick message (F4.6): goes out on the convoy channel at once, can be taken back for 5 s, and only after
 * that window is the push sent to riders whose phones may be in the background (a push cannot be recalled).
 */
import { cleanText, SEND_GAP_MS, UNDO_MS, type PhraseId, type QuickMsg, type QuickTarget } from './phrases';

export type SendResult = 'sent' | 'tooFast' | 'notConnected' | 'empty';

export type SenderDeps = {
  myId: () => string | null;
  /** false when not connected to the group */
  sendChannel: (m: QuickMsg) => boolean;
  pushLater: (m: QuickMsg) => void;
  newId: () => string;
  now?: () => number;
  onUndoChange?: (open: QuickMsg | null) => void;
};

export function createQuickSender(deps: SenderDeps) {
  const now = deps.now ?? Date.now;
  let lastSentAt: number | null = null;
  let open: QuickMsg | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const close = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    open = null;
    deps.onUndoChange?.(null);
  };

  return {
    send(input: { phrase?: PhraseId; text?: string; to: QuickTarget }): SendResult {
      const me = deps.myId();
      const text = input.phrase ? null : cleanText(input.text ?? '');
      if (!me || (!input.phrase && !text)) return 'empty';
      const t = now();
      if (lastSentAt !== null && t - lastSentAt < SEND_GAP_MS) return 'tooFast';
      const msg: QuickMsg = { uid: me, id: deps.newId(), to: input.to, phrase: input.phrase ?? null, text, sentAt: t };
      if (!deps.sendChannel(msg)) return 'notConnected';
      lastSentAt = t;
      if (open) {
        // a newer message ends the older one's undo window: its push goes out now
        const prev = open;
        close();
        deps.pushLater(prev);
      }
      open = msg;
      deps.onUndoChange?.(msg);
      timer = setTimeout(() => {
        const m = open;
        close();
        if (m) deps.pushLater(m);
      }, UNDO_MS);
      return 'sent';
    },

    /** Takes the last message back, if still within 5 s. */
    undo(): boolean {
      const m = open;
      if (!m) return false;
      close();
      deps.sendChannel({ ...m, phrase: null, text: null, retract: true, sentAt: now() });
      return true;
    },

    isUndoOpen: () => open !== null,
    dispose() {
      if (timer) clearTimeout(timer);
      timer = null;
      open = null;
    },
  };
}
export type QuickSender = ReturnType<typeof createQuickSender>;
