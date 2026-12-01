/** Sending side of quick messages (F4.6): one sender per RideMode screen, wired to the convoy channel and the push. */
import { useEffect, useMemo, useState } from 'react';
import { secureUuid } from '@/lib/random';
import { useSession } from '@/features/auth/session';
import { convoy } from '../index';
import { sendQuickPush } from '../fanout';
import { useConvoy } from '../convoyStore';
import type { QuickMsg } from './phrases';
import { createQuickSender } from './sender';

export function useQuickMessages() {
  const [undoMsg, setUndoMsg] = useState<QuickMsg | null>(null);
  const sender = useMemo(
    () =>
      createQuickSender({
        myId: () => useSession.getState().userId,
        sendChannel: (m) => convoy.sendQuick(m),
        pushLater: (m) => {
          const eventId = useConvoy.getState().eventId;
          if (eventId) sendQuickPush(eventId, m);
        },
        newId: secureUuid,
        onUndoChange: setUndoMsg,
      }),
    [],
  );
  useEffect(() => () => sender.dispose(), [sender]);
  return { send: sender.send, undo: sender.undo, undoMsg };
}
