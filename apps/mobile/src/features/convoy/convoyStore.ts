/** What the UI knows about my sharing (F4.4). Not persisted: after a restart I am NOT sharing until I opt in again. */
import { create } from 'zustand';
import type { RiderMap } from './subscriber';

export type EndReason = 'user' | 'expired' | 'ride_ended' | 'left' | 'signed_out';
export type ShareStatus = 'off' | 'starting' | 'on' | 'reconnecting';

export type ConvoyState = {
  status: ShareStatus;
  eventId: string | null;
  eventTitle: string;
  startedAt: string | null;
  expiresAt: string | null;
  /** when my last position actually left the phone; null until GPS gives one */
  lastSentAt: number | null;
  sharers: string[];
  riders: RiderMap;
  ended: { eventId: string; title: string; reason: EndReason } | null;
};

export const initialConvoyState: ConvoyState = {
  status: 'off', eventId: null, eventTitle: '', startedAt: null, expiresAt: null, lastSentAt: null, sharers: [], riders: {}, ended: null,
};

export const useConvoy = create<ConvoyState>(() => initialConvoyState);

export const isSharing = (s: Pick<ConvoyState, 'status'>) => s.status === 'on' || s.status === 'reconnecting';
