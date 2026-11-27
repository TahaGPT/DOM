/**
 * What the rider typed during sign-in (F1.2). Kept outside the screens so "Change number" → back shows the number
 * they entered (Prototype lecture: preserve input), and the resend timer survives screen changes.
 */
import { create } from 'zustand';

export const RESEND_SECONDS = 60;

type Draft = { digits: string; e164: string | null; sentAt: number | null };

export const useAuthDraft = create<Draft>(() => ({ digits: '', e164: null, sentAt: null }));

export const setDigits = (digits: string) => useAuthDraft.setState({ digits });
export const markSent = (e164: string, now = Date.now()) => useAuthDraft.setState({ e164, sentAt: now });
export const clearDraft = () => useAuthDraft.setState({ digits: '', e164: null, sentAt: null });

/** Whole seconds until "Resend code" is allowed again. */
export const resendRemaining = (sentAt: number | null, now = Date.now()) =>
  sentAt == null ? 0 : Math.max(0, Math.ceil((sentAt + RESEND_SECONDS * 1000 - now) / 1000));

export const formatCountdown = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
