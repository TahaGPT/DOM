/** F7.7 — Family Beacon. Names mirror the database functions in migration 20261202000003. */
export type Recipient = { name: string; /** E.164, e.g. +923001234567 */ phone: string };
export type Destination = { lat: number; lng: number; label: string };

/** The beacon that is live right now. Kept on the phone so it survives closing the app; the phone numbers stay here for the "send it from my phone" fallback. */
export type ActiveBeacon = {
  id: string;
  token: string;
  destination: Destination | null;
  recipients: Recipient[];
  startedAt: string;
  expiresAt: string;
};

export type BeaconHistoryItem = {
  id: string;
  destLabel: string | null;
  names: string[];
  startedAt: string;
  expiresAt: string;
  arrivedAt: string | null;
  stoppedAt: string | null;
};

export type NotifyResult = { smsAvailable: boolean; sent: number; failed: number; already?: boolean; message?: string; results?: { name: string; ok: boolean }[] };
