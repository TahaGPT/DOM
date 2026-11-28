/**
 * useContacts (F1.5): React hook for managing emergency & Help Circle contacts.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addContact,
  fetchContacts,
  MAX_CONTACTS,
  reorderContacts,
  restoreContact,
  sendTestSms,
  softDeleteContact,
  updateContact,
  type EmergencyContact,
  type EmergencyContactInput,
  type TestSmsStatus,
} from './api';

export type UseContactsResult = {
  contacts: EmergencyContact[];
  loading: boolean;
  error: string | null;
  atMaxLimit: boolean;
  testStatusById: Record<string, TestSmsStatus>;
  reload: () => Promise<void>;
  add: (input: EmergencyContactInput) => Promise<EmergencyContact>;
  update: (id: string, patch: Partial<EmergencyContactInput>) => Promise<EmergencyContact>;
  softDelete: (id: string) => Promise<void>;
  restore: (id: string) => Promise<void>;
  move: (id: string, direction: 'up' | 'down') => Promise<void>;
  sendTest: (id: string) => Promise<TestSmsStatus>;
};

export function useContacts(): UseContactsResult {
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [testStatusById, setTestStatusById] = useState<Record<string, TestSmsStatus>>({});
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchContacts();
      if (mounted.current) setContacts(list);
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : 'Failed to load contacts');
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchContacts()
      .then((list) => {
        if (!cancelled && mounted.current) setContacts(list);
      })
      .catch((e) => {
        if (!cancelled && mounted.current) {
          setError(e instanceof Error ? e.message : 'Failed to load contacts');
        }
      })
      .finally(() => {
        if (!cancelled && mounted.current) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const add = useCallback(
    async (input: EmergencyContactInput) => {
      const created = await addContact(input);
      await reload();
      return created;
    },
    [reload],
  );

  const update = useCallback(
    async (id: string, patch: Partial<EmergencyContactInput>) => {
      const updated = await updateContact(id, patch);
      await reload();
      return updated;
    },
    [reload],
  );

  const softDelete = useCallback(
    async (id: string) => {
      setContacts((prev) => prev.filter((c) => c.id !== id));
      await softDeleteContact(id);
      await reload();
    },
    [reload],
  );

  const restore = useCallback(
    async (id: string) => {
      await restoreContact(id);
      await reload();
    },
    [reload],
  );

  const move = useCallback(
    async (id: string, direction: 'up' | 'down') => {
      const idx = contacts.findIndex((c) => c.id === id);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= contacts.length) return;
      const next = [...contacts];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item!);
      setContacts(next);
      await reorderContacts(next.map((c) => c.id));
    },
    [contacts],
  );

  const sendTest = useCallback(async (id: string): Promise<TestSmsStatus> => {
    setTestStatusById((prev) => ({ ...prev, [id]: 'sending' }));
    const res = await sendTestSms(id);
    if (mounted.current) {
      setTestStatusById((prev) => ({ ...prev, [id]: res.status }));
    }
    return res.status;
  }, []);

  return {
    contacts,
    loading,
    error,
    atMaxLimit: contacts.length >= MAX_CONTACTS,
    testStatusById,
    reload,
    add,
    update,
    softDelete,
    restore,
    move,
    sendTest,
  };
}

