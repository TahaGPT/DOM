// ai-assistant Edge Function (F6.4). JWT verified by the gateway; the handler also looks the caller up.
// Model: Gemini by default (cheapest tier, free key). Secrets, set with `supabase secrets set` and never committed:
//   GEMINI_API_KEY   required for the default provider
//   GEMINI_MODEL     optional, default gemini-2.5-flash-lite
//   AI_PROVIDER      optional, "gemini" (default) or "anthropic" (then ANTHROPIC_API_KEY is needed)
// The conversation is not stored: the phone keeps it and sends it each time; the server only counts how many conversations a rider starts per month.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { callGemini } from './gemini.ts';
import { handle, type ChatMessage, type ModelResult } from './handler.ts';
import { OUTPUT_SCHEMA } from './schema.ts';

const sb = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
const PROVIDER = (Deno.env.get('AI_PROVIDER') ?? 'gemini').toLowerCase();

async function callClaude({ system, messages }: { system: string; messages: ChatMessage[] }): Promise<ModelResult> {
  // Loaded only when chosen, so the default Gemini path never needs the Anthropic key or package.
  const { default: Anthropic } = await import('npm:@anthropic-ai/sdk@1.16.0');
  const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') ?? '' });
  // Structured output keeps the reply in the agreed shape. Sonnet 5.5 refuses forced tool use, so no tool_choice here.
  const res = await anthropic.beta.messages.create({
    model: 'claude-sonnet-5-5',
    max_tokens: 8000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    cache_control: { type: 'ephemeral' },
    system,
    messages,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: OUTPUT_SCHEMA } },
  });
  if (res.stop_reason === 'refusal') return { refused: true };
  return { text: res.content.filter((b) => b.type === 'text').map((b) => (b as { text: string }).text).join('') };
}

Deno.serve((req) =>
  handle(req, {
    async getUserId(r) {
      const auth = r.headers.get('Authorization') ?? '';
      if (!auth) return null;
      const { data, error } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, '').trim());
      return error ? null : (data.user?.id ?? null);
    },
    async consumeChat(userId, month, limit) {
      const { data, error } = await sb.rpc('ai_consume_chat', { p_user: userId, p_month: month, p_limit: limit });
      if (error) throw new Error(error.message);
      const row = (data as { allowed: boolean; used: number }[])[0];
      return { allowed: !!row?.allowed, used: Number(row?.used ?? 0) };
    },
    callModel(a): Promise<ModelResult> {
      return PROVIDER === 'anthropic' ? callClaude(a) : callGemini({ apiKey: Deno.env.get('GEMINI_API_KEY') ?? '', model: Deno.env.get('GEMINI_MODEL') ?? undefined }, a);
    },
  }),
);
