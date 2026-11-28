/**
 * Non-emergency help & location preview helpers (F3.3):
 *   - NEVER calls emergencyCall() or dials emergency services.
 *   - Group ride: broadcasts `help` ping + push fanout payload.
 *   - Solo ride: opens native Share sheet with message + Google Maps link.
 *   - Logs an `assist` entry in `incidentStore`.
 */
import { Share } from 'react-native';
import type { GpsFix } from '@dom/engine/ride';
import { buildMapLink } from './messages';
import { useIncidentStore } from './incidentStore';

export type EmergencyHelpType = 'accident' | 'medical';
export type NonEmergencyHelpType = 'breakdown' | 'flat_tyre' | 'out_of_fuel' | 'lost';
export type HelpType = EmergencyHelpType | NonEmergencyHelpType;
export type NearbyCategory = 'mechanic' | 'tyre' | 'fuel' | null;

export const NEARBY_CATEGORY_BY_HELP: Record<NonEmergencyHelpType, NearbyCategory> = {
  breakdown: 'mechanic',
  flat_tyre: 'tyre',
  out_of_fuel: 'fuel',
  lost: null,
};

export type LocationPreviewInfo = {
  available: boolean;
  hasAnyFix: boolean;
  accuracyM: number | null;
  staleMinutes: number;
  lat: number | null;
  lng: number | null;
};

const STALE_THRESHOLD_MS = 60_000;

export function formatLocationPreview(
  fix: GpsFix | null,
  nowMs: number = Date.now(),
): LocationPreviewInfo {
  if (!fix) {
    return {
      available: false,
      hasAnyFix: false,
      accuracyM: null,
      staleMinutes: 0,
      lat: null,
      lng: null,
    };
  }
  const ageMs = Math.max(0, nowMs - fix.t);
  const stale = ageMs > STALE_THRESHOLD_MS;
  return {
    available: !stale,
    hasAnyFix: true,
    accuracyM: typeof fix.acc === 'number' && Number.isFinite(fix.acc) ? Math.round(fix.acc) : null,
    staleMinutes: Math.max(1, Math.round(ageMs / 60_000)),
    lat: fix.lat,
    lng: fix.lng,
  };
}

export type GroupHelpPingPayload = {
  kind: 'help';
  helpType: NonEmergencyHelpType;
  message: string;
  lat: number | null;
  lng: number | null;
  eventId: string;
};

export function buildGroupPingPayload(params: {
  helpType: NonEmergencyHelpType;
  message: string;
  lat: number | null;
  lng: number | null;
  eventId: string;
}): GroupHelpPingPayload {
  return {
    kind: 'help',
    helpType: params.helpType,
    message: params.message,
    lat: params.lat,
    lng: params.lng,
    eventId: params.eventId,
  };
}

export type NonEmergencyDeps = {
  broadcastGroupPing: (payload: GroupHelpPingPayload) => Promise<void>;
  openShareSheet: (text: string) => Promise<void>;
  recordAssist: (helpType: string, place?: string | null) => void;
};

const defaultDeps: NonEmergencyDeps = {
  async broadcastGroupPing() {
    // Realtime convoy broadcast & push-fanout land in F4.4/F4.5.
  },
  async openShareSheet(text: string) {
    await Share.share({ message: text });
  },
  recordAssist(helpType, place) {
    useIncidentStore.getState().recordAssistIncident(helpType, place);
  },
};

export async function sendNonEmergencyHelp(
  params: {
    helpType: NonEmergencyHelpType;
    message: string;
    lat: number | null;
    lng: number | null;
    eventId?: string | null;
  },
  deps: NonEmergencyDeps = defaultDeps,
): Promise<{ mode: 'group' | 'solo'; nearbyCategory: NearbyCategory }> {
  const link = buildMapLink(params.lat, params.lng);
  const fullText = `${params.message.trim()} ${link}`.trim();

  if (params.eventId) {
    const payload = buildGroupPingPayload({
      helpType: params.helpType,
      message: params.message.trim(),
      lat: params.lat,
      lng: params.lng,
      eventId: params.eventId,
    });
    await deps.broadcastGroupPing(payload);
    deps.recordAssist(params.helpType, params.lat !== null && params.lng !== null ? `${params.lat.toFixed(4)}, ${params.lng.toFixed(4)}` : null);
    return { mode: 'group', nearbyCategory: NEARBY_CATEGORY_BY_HELP[params.helpType] };
  }

  await deps.openShareSheet(fullText);
  deps.recordAssist(params.helpType, params.lat !== null && params.lng !== null ? `${params.lat.toFixed(4)}, ${params.lng.toFixed(4)}` : null);
  return { mode: 'solo', nearbyCategory: NEARBY_CATEGORY_BY_HELP[params.helpType] };
}

