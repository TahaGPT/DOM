// ai-assistant Edge Function (F6.4). JWT verified by the gateway; the handler also looks the caller up.
// Needs the secret ANTHROPIC_API_KEY (set with `supabase secrets set`, never committed). The conversation is not stored:
// the phone keeps it and sends it each time; the server only counts how many conversations a rider starts per month.
import Anthropic from 'npm:@anthropic-ai/sdk@1.16.0';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle, type ModelResult } from './handler.ts';
import { OUTPUT_SCHEMA } from './schema.ts';

const sb = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') ?? '' });

const MODEL = 'claude-sonnet-5-5';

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
    async callModel({ system, messages }): Promise<ModelResult> {
      // Structured output keeps the reply in the agreed shape. Sonnet 5.5 refuses forced tool use, so no tool_choice here.
      // Low effort: this is a short chat turn. The refusal fallback is on, so a declined request is retried on the fallback model by the API.
      const res = await anthropic.beta.messages.create({
        model: MODEL,
        max_tokens: 8000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        cache_control: { type: 'ephemeral' },
        system,
        messages,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: OUTPUT_SCHEMA } },
      });
      if (res.stop_reason === 'refusal') return { refused: true };
      const text = res.content.filter((b) => b.type === 'text').map((b) => (b as { text: string }).text).join('');
      return { text };
    },
  }),
);
