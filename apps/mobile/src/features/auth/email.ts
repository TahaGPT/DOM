/** Email + password rules (F1.2), checked on the phone before anything is sent (N5). */
import { create } from 'zustand';

export const MIN_PASSWORD = 8;
/** bcrypt ignores anything past 72 bytes */
export const MAX_PASSWORD = 72;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const cleanEmail = (v: string) => v.trim().toLowerCase();

export function emailProblem(v: string): 'empty' | 'invalid' | null {
  const e = cleanEmail(v);
  if (!e) return 'empty';
  return EMAIL.test(e) && e.length <= 254 ? null : 'invalid';
}

export function passwordProblem(v: string): 'empty' | 'short' | 'long' | null {
  if (!v) return 'empty';
  if (v.length < MIN_PASSWORD) return 'short';
  return new TextEncoder().encode(v).length > MAX_PASSWORD ? 'long' : null;
}

/** Codes are 6 digits by default; a project may use up to 10. */
export const cleanCode = (v: string) => v.replace(/\D/g, '').slice(0, 10);
export const codeComplete = (v: string) => v.length >= 6;

/** The typed address survives moving between screens. The password is never kept. */
export const useEmailDraft = create<{ email: string; sentAt: number | null }>(() => ({ email: '', sentAt: null }));
export const setEmail = (email: string) => useEmailDraft.setState({ email });
export const markEmailSent = (now = Date.now()) => useEmailDraft.setState({ sentAt: now });
export const clearEmailDraft = () => useEmailDraft.setState({ email: '', sentAt: null });
