/** What the UI knows about my sharing (F4.4). Not persisted: after a restart I am NOT sharing until I opt in again. */
import { create } from 'zustand';
import type { QuickMsg } from './quickMessages/phrases';
import type { RiderMap } from './subscriber';

export type EndReason = 'user' | 'expired' | 'ride_ended' | 'left' | 'signed_out';
export type PingKind = 'regroup' | 'regroup_cancel' | 'pulling_over';
export const PING_KINDS: PingKind[] = ['regroup', 'regroup_cancel', 'pulling_over'];
export type QuickEvent = { msg: QuickMsg; receivedAt: number; seq: number };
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
  /** the latest Regroup / pulling-over ping from someone else */
  ping: { kind: PingKind; fromId: string; at: number } | null;
  /** the latest quick message (or retraction) from someone else */
  quick: QuickEvent | null;
};

export const initialConvoyState: ConvoyState = {
  status: 'off', eventId: null, eventTitle: '', startedAt: null, expiresAt: null, lastSentAt: null, sharers: [], riders: {}, ended: null, ping: null, quick: null,
};

export const useConvoy = create<ConvoyState>(() => initialConvoyState);

export const isSharing = (s: Pick<ConvoyState, 'status'>) => s.status === 'on' || s.status === 'reconnecting';
