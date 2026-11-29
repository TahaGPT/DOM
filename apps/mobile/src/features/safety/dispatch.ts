/**
 * SOS dispatch client (F3.2):
 *   - Calls `sos-dispatch` Edge Function with direct retries every 3 s for up to 30 s
 *     (never queued in the generic offline queue).
 *   - If offline OR `sos-dispatch` has not succeeded within 10 s, opens the native SMS
 *     composer (`expo-sms`) pre-filled with cached emergency contacts + Google Maps link.
 *   - Provides nearest-hospital lookup & resolve ("I'm safe") API.
 */
import * as SMS from 'expo-sms';
import NetInfo from '@react-native-community/netinfo';
import { config, emergencyNumber } from '@/lib/env';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import { readContactsCache, type CachedEmergencyContact } from '@/features/contacts/cache';
import { emergencyCall } from './emergencyCall';
import { buildMapLink, buildSosSmsText, type MessageLanguage } from './messages';

export type DispatchActionStatus =
  | 'sending'
  | 'delivered'
  | 'failed'
  | 'composer_opened'
  | 'active'
  | 'stopped';

export type DispatchActionKind =
  | 'push_group'
  | 'sms'
  | 'sms_native'
  | 'call'
  | 'live_track'
  | 'followup_sms'
  | 'followup_push';

export type IncidentActionItem = {
  id: string;
  incidentId: string;
  kind: DispatchActionKind;
  targetLabel: string;
  status: DispatchActionStatus;
  detail?: string | null;
  createdAt: string;
};

export type NearestHospital = {
  id: string;
  name: string;
  distanceM: number;
  phone: string | null;
  lat: number;
  lng: number;
};

export type DispatchInput = {
  incidentId: string;
  type: 'crash' | 'manual';
  userId: string;
  riderName: string;
  riderPhone: string;
  language: MessageLanguage;
  eventId?: string | null;
  lat: number | null;
  lng: number | null;
  place?: string | null;
};

export type DispatchResult = {
  ok: boolean;
  offlineFallbackOpened: boolean;
  liveTrackToken: string | null;
  actions: IncidentActionItem[];
};

export type DispatchDeps = {
  isOnline: () => Promise<boolean>;
  postSosDispatch: (
    payload: Record<string, unknown>,
  ) => Promise<{ ok: boolean; liveTrackToken: string | null; actions: IncidentActionItem[] }>;
  getCachedContacts: (userId: string) => Promise<CachedEmergencyContact[]>;
  openNativeSmsComposer: (recipients: string[], body: string) => Promise<boolean>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  onActionsUpdate?: (actions: IncidentActionItem[]) => void;
};

const RETRY_INTERVAL_MS = 3000;
const RETRY_WINDOW_MS = 30_000;
const NATIVE_SMS_FALLBACK_AFTER_MS = 10_000;

async function defaultPostSosDispatch(payload: Record<string, unknown>) {
  if (!isSupabaseConfigured() || !config.supabaseUrl) {
    throw new Error('supabase_not_configured');
  }
  const sb = getSupabase();
  const { data: sessionData } = await sb.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('not_signed_in');

  const res = await fetch(`${config.supabaseUrl}/functions/v1/sos-dispatch`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: config.supabaseKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`sos_dispatch_${res.status}`);
  const out = (await res.json()) as {
    liveTrackToken?: string | null;
    actions?: IncidentActionItem[];
  };
  return {
    ok: true,
    liveTrackToken: out.liveTrackToken ?? null,
    actions: Array.isArray(out.actions) ? out.actions : [],
  };
}

async function defaultOpenNativeSms(recipients: string[], body: string): Promise<boolean> {
  if (recipients.length === 0) return false;
  try {
    const avail = await SMS.isAvailableAsync();
    if (!avail) return false;
    await SMS.sendSMSAsync(recipients, body);
    return true;
  } catch {
    return false;
  }
}

export function createDefaultDispatchDeps(
  onActionsUpdate?: (actions: IncidentActionItem[]) => void,
): DispatchDeps {
  return {
    isOnline: async () => {
      try {
        const state = await NetInfo.fetch();
        return state.isConnected !== false && state.isInternetReachable !== false;
      } catch {
        return true;
      }
    },
    postSosDispatch: defaultPostSosDispatch,
    getCachedContacts: (uid) => readContactsCache(uid),
    openNativeSmsComposer: defaultOpenNativeSms,
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    now: () => Date.now(),
    onActionsUpdate,
  };
}

export async function dispatchIncident(
  input: DispatchInput,
  deps: DispatchDeps = createDefaultDispatchDeps(),
): Promise<DispatchResult> {
  const startedAt = deps.now();
  const actions: IncidentActionItem[] = [];
  let offlineFallbackOpened = false;

  const triggerNativeSmsFallback = async () => {
    if (offlineFallbackOpened) return;
    offlineFallbackOpened = true;
    const contacts = (await deps.getCachedContacts(input.userId)).filter((c) => c.smsEnabled);
    const recipients = contacts.map((c) => c.phoneE164);
    const placeLabel =
      input.place ??
      (input.lat !== null && input.lng !== null
        ? `${input.lat.toFixed(4)}, ${input.lng.toFixed(4)}`
        : 'their route');
    const body = buildSosSmsText({
      language: input.language,
      name: input.riderName,
      place: placeLabel,
      link: buildMapLink(input.lat, input.lng),
      phone: input.riderPhone,
      emergencyNum: emergencyNumber('rescue').number ?? undefined,
    });
    const opened = await deps.openNativeSmsComposer(recipients, body);
    const fallbackAction: IncidentActionItem = {
      id: `local_sms_${deps.now()}`,
      incidentId: input.incidentId,
      kind: 'sms_native',
      targetLabel: contacts.map((c) => c.name).join(', ') || 'Emergency contacts',
      status: opened ? 'composer_opened' : 'failed',
      createdAt: new Date(deps.now()).toISOString(),
    };
    actions.push(fallbackAction);
    deps.onActionsUpdate?.([...actions]);
  };

  const online = await deps.isOnline();
  if (!online) {
    await triggerNativeSmsFallback();
  }

  // Attempt F3.4 emergency call in parallel (Android opt-in auto-dial or iOS/UI fallback)
  const callPromise = emergencyCall({ lat: input.lat, lng: input.lng })
    .then((outcome): IncidentActionItem | null => {
      if (!outcome.resolved.number) return null;
      return {
        id: `local_call_${deps.now()}`,
        incidentId: input.incidentId,
        kind: 'call',
        targetLabel: outcome.resolved.isTest
          ? `${outcome.resolved.number} (TEST)`
          : outcome.resolved.number,
        status: outcome.status,
        detail: outcome.detail,
        createdAt: new Date(deps.now()).toISOString(),
      };
    })
    .catch(() => null);

  const payload = {
    incident_id: input.incidentId,
    type: input.type,
    event_id: input.eventId ?? null,
    location: { lat: input.lat, lng: input.lng, place: input.place ?? null },
  };

  // Direct-retry loop: every 3 s for up to 30 s
  while (true) {
    try {
      const res = await deps.postSosDispatch(payload);
      if (res.ok) {
        // The server was reached but no contact SMS was accepted (no SMS provider, provider down, no contacts on the
        // server): the rider's family would hear nothing. Hand the alert to the phone's own SMS app instead.
        const smsAccepted = res.actions.some((a) => a.kind === 'sms' && (a.status === 'sending' || a.status === 'delivered'));
        if (!smsAccepted && !offlineFallbackOpened) {
          await triggerNativeSmsFallback();
        }
        const callAct = await callPromise;
        const merged = [
          ...res.actions,
          ...(callAct ? [callAct] : []),
          ...actions.filter((a) => a.kind === 'sms_native'),
        ];
        deps.onActionsUpdate?.(merged);
        return {
          ok: true,
          offlineFallbackOpened,
          liveTrackToken: res.liveTrackToken,
          actions: merged,
        };
      }
    } catch {
      // retry
    }

    const elapsed = deps.now() - startedAt;
    if (!offlineFallbackOpened && elapsed >= NATIVE_SMS_FALLBACK_AFTER_MS) {
      await triggerNativeSmsFallback();
    }
    if (elapsed >= RETRY_WINDOW_MS) {
      if (!offlineFallbackOpened) {
        await triggerNativeSmsFallback();
      }
      const callAct = await callPromise;
      const finalActions = callAct ? [...actions, callAct] : actions;
      return {
        ok: false,
        offlineFallbackOpened,
        liveTrackToken: null,
        actions: finalActions,
      };
    }
    await deps.sleep(RETRY_INTERVAL_MS);
  }
}

export async function resolveIncidentRemote(incidentId: string): Promise<boolean> {
  if (!isSupabaseConfigured() || !config.supabaseUrl) return false;
  try {
    const sb = getSupabase();
    const { data: sessionData } = await sb.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) return false;
    const res = await fetch(`${config.supabaseUrl}/functions/v1/sos-dispatch?action=resolve`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: config.supabaseKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ incident_id: incidentId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchNearestHospitals(
  lat: number | null,
  lng: number | null,
): Promise<NearestHospital[]> {
  if (lat === null || lng === null || !isSupabaseConfigured()) return [];
  try {
    const sb = getSupabase();
    const { data, error } = await sb
      .from('pois')
      .select('id, name, phone, lat, lng')
      .eq('category', 'hospital')
      .limit(5);
    if (error || !data) return [];
    return (data as { id: string; name: string; phone?: string | null; lat: number; lng: number }[]).map(
      (r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone ?? null,
        lat: r.lat,
        lng: r.lng,
        distanceM: Math.round(haversineMeters(lat, lng, r.lat, r.lng)),
      }),
    );
  } catch {
    return [];
  }
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

