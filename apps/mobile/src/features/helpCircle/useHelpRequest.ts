/**
 * useHelpRequest hook (F3.6):
 *   - Manages the full Help Circle lifecycle: selecting recipients, selecting problem,
 *     5 s countdown, dispatch, Realtime status updates, close actions.
 *   - Subscribes to Supabase Realtime for recipient status updates.
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { secureUuid } from '@/lib/random';
import { useSession } from '@/features/auth/session';
import { riderNameFor } from '@/features/safety/incidentContext';
import { fetchContacts, type EmergencyContact } from '@/features/contacts/api';
import {
  applyStatusUpdate,
  initialLadder,
  type StatusLadder,
  type RecipientStatus,
} from './statusLadder';
import type { HelpProblem } from './problemToCategory';

export const COUNTDOWN_S = 5;

export type HelpRecipient = {
  id: string; // contact id or '__all__'
  name: string;
  phoneE164: string | null;
  smsEnabled: boolean;
  pushToken: string | null;
};

export type HelpRequestRecipientRow = {
  id: string;
  name: string;
  status: RecipientStatus;
  seen_at: string | null;
  replied_at: string | null;
  reply: string | null;
};

export type DispatchResponse = {
  requestId: string;
  recipients?: { contactId: string; status: RecipientStatus; channel: 'push' | 'sms' | 'composer' }[];
  composerRecipients: { name: string; phoneE164: string | null }[];
  smsBody: string;
};

export type HelpPhase =
  | 'selectPeople'
  | 'selectProblem'
  | 'countdown'
  | 'dispatching'
  | 'sent'
  | 'closed';

export type UseHelpRequestDeps = {
  /** The server resolves recipients from the rider's own Help Circle: the client sends contact ids only. */
  invokeDispatch: (body: {
    clientId: string;
    problem: HelpProblem;
    note: string | null;
    lat: number | null;
    lng: number | null;
    contactIds: string[];
  }) => Promise<DispatchResponse>;
  closeRequest: (requestId: string, status: 'sorted' | 'moving' | 'cancelled') => Promise<void>;
  now?: () => number;
};

function makeDefaultDeps(): UseHelpRequestDeps {
  return {
    async invokeDispatch(body) {
      if (!isSupabaseConfigured()) throw new Error('offline');
      const sb = getSupabase();
      const { data, error } = await sb.functions.invoke('help-dispatch', { body });
      if (error) throw error;
      return data as DispatchResponse;
    },
    async closeRequest(requestId, status) {
      if (!isSupabaseConfigured()) return;
      const sb = getSupabase();
      await sb.functions.invoke(`help-dispatch?action=close&requestId=${requestId}&status=${status}`, { body: {} });
    },
  };
}

const PROBLEM_TEXT: Record<HelpProblem, string> = {
  puncture: 'Puncture',
  fuel: 'Out of fuel',
  wont_start: "Won't start",
  battery: 'Battery/charge issue',
  lost: 'Lost',
  other: 'Needs help',
};
const problemText = (p: HelpProblem) => PROBLEM_TEXT[p] ?? PROBLEM_TEXT.other;

export function useHelpRequest(
  lat: number | null,
  lng: number | null,
  deps: UseHelpRequestDeps = makeDefaultDeps(),
) {
  const userId = useSession((s) => s.userId);

  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [phase, setPhase] = useState<HelpPhase>('selectPeople');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [problem, setProblem] = useState<HelpProblem | null>(null);
  const [note, setNote] = useState('');
  const [countdown, setCountdown] = useState(COUNTDOWN_S);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [recipients, setRecipients] = useState<HelpRequestRecipientRow[]>([]);
  const [ladders, setLadders] = useState<Record<string, StatusLadder>>({});
  const [error, setError] = useState<string | null>(null);
  const [composerSmsBody, setComposerSmsBody] = useState<string | null>(null);
  /** People the phone's own SMS app must reach (no push/SMS from the server for them). */
  const [composerRecipients, setComposerRecipients] = useState<{ name: string; phoneE164: string | null }[]>([]);
  /** true when DOM's server could not be reached at all: nothing has been sent yet. */
  const [offline, setOffline] = useState(false);

  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Secure id from expo-crypto: Hermes has no global crypto, so crypto.randomUUID() crashed this screen on phones.
  const clientIdRef = useRef(secureUuid());

  // Load help-circle contacts
  useEffect(() => {
    if (!userId) return;
    fetchContacts().then((all) => {
      setContacts(all.filter((c) => c.helpCircle && !c.deletedAt));
    });
  }, [userId]);

  // ── Selection ──────────────────────────────────────────────────────────────
  const toggleContact = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelectedIds(new Set(contacts.map((c) => c.id)));
  }, [contacts]);

  // ── Dispatch ───────────────────────────────────────────────────────────────
  const dispatch = useCallback(async () => {
    if (!problem) return;
    if (countdownRef.current) clearInterval(countdownRef.current);
    setPhase('dispatching');
    setError(null);

    const selectedContacts = contacts.filter((c) => selectedIds.has(c.id));

    try {
      const result = await deps.invokeDispatch({
        clientId: clientIdRef.current,
        problem,
        note: note.trim() || null,
        lat,
        lng,
        contactIds: selectedContacts.map((c) => c.id),
      });

      setRequestId(result.requestId);
      const now = Date.now();
      const byContact = new Map((result.recipients ?? []).map((r) => [r.contactId, r.status]));
      setLadders(
        Object.fromEntries(
          selectedContacts.map((c) => {
            const st = byContact.get(c.id);
            const ladder = initialLadder();
            return [c.id, st && st !== 'sending' ? applyStatusUpdate(ladder, st, now) : ladder];
          }),
        ),
      );
      setComposerRecipients(result.composerRecipients ?? []);
      setComposerSmsBody(result.composerRecipients?.length ? result.smsBody : null);
      setOffline(false);
      setPhase('sent');
    } catch {
      // DOM's server is unreachable: nothing was sent. Hand everyone to the phone's own SMS app, labelled honestly.
      const where = lat !== null && lng !== null ? ` https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}` : '';
      setComposerRecipients(selectedContacts.map((c) => ({ name: c.name, phoneE164: c.phoneE164 })));
      setComposerSmsBody(`DOM: ${riderNameFor(userId)} has stopped: ${problemText(problem)}.${note.trim() ? ` "${note.trim()}"` : ''}${where ? ` Location:${where}` : ''}`);
      setOffline(true);
      setError('offline');
      setPhase('sent');
    }
  }, [problem, contacts, selectedIds, note, lat, lng, deps, userId]);

  // Keep a stable ref to dispatch so the countdown interval can call the latest version
  const dispatchRef = useRef(dispatch);
  useEffect(() => { dispatchRef.current = dispatch; }, [dispatch]);

  // ── Problem selection → starts countdown ───────────────────────────────────
  const chooseProblem = useCallback((p: HelpProblem) => {
    setProblem(p);
    setCountdown(COUNTDOWN_S);
    setPhase('countdown');
  }, []);

  useEffect(() => {
    if (phase !== 'countdown') return;
    countdownRef.current = setInterval(() => {
      setCountdown((n) => {
        if (n <= 1) {
          clearInterval(countdownRef.current!);
          void dispatchRef.current();
          return 0;
        }
        return n - 1;
      });
    }, 1000);
    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, [phase]);

  const cancelCountdown = useCallback(() => {
    if (countdownRef.current) clearInterval(countdownRef.current);
    setPhase('selectProblem');
    setCountdown(COUNTDOWN_S);
  }, []);

  // ── Realtime status subscription ──────────────────────────────────────────
  useEffect(() => {
    if (!requestId || !isSupabaseConfigured()) return;
    const sb = getSupabase();
    const channel = sb
      .channel(`help-request:${requestId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'help_request_recipients',
          filter: `request_id=eq.${requestId}`,
        },
        (payload) => {
          const row = payload.new as {
            id: string;
            contact_id: string | null;
            status: RecipientStatus;
            seen_at: string | null;
            replied_at: string | null;
            reply: string | null;
          };
          if (!row.contact_id) return;
          setLadders((prev) => {
            const current = prev[row.contact_id!] ?? initialLadder();
            return {
              ...prev,
              [row.contact_id!]: applyStatusUpdate(current, row.status, Date.now()),
            };
          });
          setRecipients((prev) =>
            prev.map((r) =>
              r.id === row.id
                ? { ...r, status: row.status, seen_at: row.seen_at, replied_at: row.replied_at, reply: row.reply }
                : r,
            ),
          );
        },
      )
      .subscribe();

    return () => { void sb.removeChannel(channel); };
  }, [requestId]);

  // ── Close actions ──────────────────────────────────────────────────────────
  const close = useCallback(async (status: 'sorted' | 'moving' | 'cancelled') => {
    if (requestId) {
      try { await deps.closeRequest(requestId, status); } catch { /* offline OK */ }
    }
    setPhase('closed');
  }, [requestId, deps]);

  return {
    composerRecipients,
    offline,
    contacts,
    phase,
    selectedIds,
    toggleContact,
    selectAll,
    problem,
    setProblem,
    chooseProblem,
    note,
    setNote,
    countdown,
    cancelCountdown,
    requestId,
    recipients,
    ladders,
    error,
    composerSmsBody,
    close,
    dispatch,
    setPhase,
  };
}
