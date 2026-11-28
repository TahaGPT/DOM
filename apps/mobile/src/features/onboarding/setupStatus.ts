/**
 * Setup completeness helper (F1.3): reads permissions + saved emergency contacts for Ready & Home "Finish setup" card.
 */
import { useCallback, useEffect, useState } from 'react';
import { kv } from '@/lib/kv';
import { getPermissionStatus, type PermissionStatus } from '@/lib/permissions';
import { LOCAL_CONTACTS_KEY } from './api';
import type { EmergencyContactDraft } from './store';

export type SetupSummary = {
  loading: boolean;
  locationGranted: boolean;
  notificationsGranted: boolean;
  hasEmergencyContact: boolean;
  allReady: boolean;
};

export function useSetupSummary(userId: string | null): SetupSummary & { refresh: () => Promise<void> } {
  const [loading, setLoading] = useState(true);
  const [locationStatus, setLocationStatus] = useState<PermissionStatus>('undetermined');
  const [notifStatus, setNotifStatus] = useState<PermissionStatus>('undetermined');
  const [hasContact, setHasContact] = useState(false);

  const refresh = useCallback(async () => {
    const [loc, notif] = await Promise.all([
      getPermissionStatus('locationForeground'),
      getPermissionStatus('notifications'),
    ]);
    const contacts = userId ? kv.getJson<EmergencyContactDraft[]>(LOCAL_CONTACTS_KEY(userId), []) : [];
    setLocationStatus(loc);
    setNotifStatus(notif);
    setHasContact(contacts.length > 0);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      getPermissionStatus('locationForeground'),
      getPermissionStatus('notifications'),
    ]).then(([loc, notif]) => {
      if (cancelled) return;
      const contacts = userId ? kv.getJson<EmergencyContactDraft[]>(LOCAL_CONTACTS_KEY(userId), []) : [];
      setLocationStatus(loc);
      setNotifStatus(notif);
      setHasContact(contacts.length > 0);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const locationGranted = locationStatus === 'granted';
  const notificationsGranted = notifStatus === 'granted';
  return {
    loading,
    locationGranted,
    notificationsGranted,
    hasEmergencyContact: hasContact,
    allReady: locationGranted && notificationsGranted && hasContact,
    refresh,
  };
}

