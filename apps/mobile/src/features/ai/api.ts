import { FunctionsHttpError } from '@supabase/supabase-js';
import { getSupabase } from '@/lib/supabase';
import type { Reply } from './types';

export type AskBike = { make: string; model: string; engineCc?: number | null; odometerKm?: number | null; recentServices?: { type: string; doneOn: string }[] };
export type AskResult =
  | { ok: true; reply: Reply }
  | { ok: false; kind: 'limit'; resetsOn: string | null; limit: number | null }
  | { ok: false; kind: 'unavailable' | 'offline' | 'bad_output' };

/** Sends the conversation to the assistant function. Never throws: every failure is a named kind the screen can explain. */
export async function askAssistant(a: { bike: AskBike; messages: { role: 'user' | 'assistant'; content: string }[]; newThread: boolean; locale: 'en' | 'ur' }): Promise<AskResult> {
  try {
    const { data, error } = await getSupabase().functions.invoke('ai-assistant', { body: a });
    if (error) {
      if (error instanceof FunctionsHttpError) {
        const status = (error.context as Response).status;
        const body = (await (error.context as Response).json().catch(() => ({}))) as { error?: string; resetsOn?: string; limit?: number };
        if (status === 429 || body.error === 'limit') return { ok: false, kind: 'limit', resetsOn: body.resetsOn ?? null, limit: body.limit ?? null };
        if (body.error === 'bad_output') return { ok: false, kind: 'bad_output' };
        return { ok: false, kind: 'unavailable' };
      }
      return { ok: false, kind: 'offline' };
    }
    const reply = (data as { reply?: Reply } | null)?.reply;
    return reply ? { ok: true, reply } : { ok: false, kind: 'unavailable' };
  } catch {
    return { ok: false, kind: 'offline' };
  }
}
