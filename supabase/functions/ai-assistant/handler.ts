// Pure handler for the `ai-assistant` Edge Function (F6.4). The model, the user lookup and the quota are injected, so this
// runs in node:test with no network. Order of events: sign-in → validate → red-flag rules (no model, no quota) → monthly
// limit → model (valid + hedged, one retry) → red-flag post-check on the answer.
import { detectRedFlags } from '../_shared/aiSafety.ts';
import { RETRY_NOTE, ruleAssessment, SYSTEM_PROMPT } from './prompt.ts';
import { escalate, hasDefinitiveClaim, parseModelReply, replyText, type Reply } from './schema.ts';

/** Fair-use cap (5 a month, owner decision) that protects the shared model quota (everything in DOM is free; this is not a paid tier). */
export const CHATS_PER_MONTH = 5;
export const MAX_MESSAGES = 14;
export const MAX_CHARS = 1000;

export type ChatMessage = { role: 'user' | 'assistant'; content: string };
export type Bike = { make: string; model: string; engineCc?: number | null; odometerKm?: number | null; recentServices?: { type: string; doneOn: string }[] };
export type Body = { locale: 'en' | 'ur'; newThread: boolean; bike: Bike; messages: ChatMessage[] };

export type ModelResult = { text: string } | { refused: true };
export type Deps = {
  getUserId: (req: Request) => Promise<string | null>;
  consumeChat: (userId: string, month: string, limit: number) => Promise<{ allowed: boolean; used: number }>;
  callModel: (a: { system: string; messages: ChatMessage[]; locale: 'en' | 'ur' }) => Promise<ModelResult>;
  now?: () => Date;
};

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

export const monthKey = (d: Date): string => d.toISOString().slice(0, 7);
export const resetsOn = (d: Date): string => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);

const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim().length > 0 && v.length <= max ? v.trim() : null);

export function parseBody(raw: unknown): Body | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const b = o.bike as Record<string, unknown> | undefined;
  const make = str(b?.make, 60);
  const model = str(b?.model, 60);
  if (!make || !model) return null;
  const msgs = o.messages;
  if (!Array.isArray(msgs) || msgs.length < 1 || msgs.length > MAX_MESSAGES) return null;
  const messages: ChatMessage[] = [];
  for (const m of msgs) {
    const role = (m as ChatMessage)?.role;
    const content = str((m as ChatMessage)?.content, MAX_CHARS);
    if ((role !== 'user' && role !== 'assistant') || !content) return null;
    messages.push({ role, content });
  }
  if (messages[0]!.role !== 'user' || messages[messages.length - 1]!.role !== 'user') return null;
  const services = Array.isArray(b?.recentServices) ? (b!.recentServices as { type?: unknown; doneOn?: unknown }[]).slice(0, 6).filter((s) => typeof s.type === 'string' && typeof s.doneOn === 'string').map((s) => ({ type: String(s.type).slice(0, 20), doneOn: String(s.doneOn).slice(0, 10) })) : [];
  return {
    locale: o.locale === 'ur' ? 'ur' : 'en',
    newThread: o.newThread === true,
    bike: { make, model, engineCc: typeof b?.engineCc === 'number' ? b.engineCc : null, odometerKm: typeof b?.odometerKm === 'number' ? Math.round(b.odometerKm) : null, recentServices: services },
    messages,
  };
}

/** The bike's details go at the top of the first message, so the system prompt stays identical for every rider (and cacheable). */
export function withBikeContext(body: Body): ChatMessage[] {
  const { bike } = body;
  const ctx = [`Bike: ${bike.make} ${bike.model}`, bike.engineCc ? `Engine: ${bike.engineCc} cc` : null, bike.odometerKm != null ? `Odometer: about ${bike.odometerKm} km` : null,
    bike.recentServices?.length ? `Recent services: ${bike.recentServices.map((s) => `${s.type} (${s.doneOn})`).join(', ')}` : null, `Language code: ${body.locale}`].filter(Boolean).join('\n');
  return body.messages.map((m, i) => (i === 0 ? { ...m, content: `${ctx}\n\nRider: ${m.content}` } : m));
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'method' });
  const userId = await deps.getUserId(req);
  if (!userId) return json(401, { error: 'unauthorized' });

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json(400, { error: 'bad_request' });
  }
  const body = parseBody(raw);
  if (!body) return json(400, { error: 'bad_request' });
  const now = deps.now?.() ?? new Date();

  // 1. Dangerous symptoms are answered by rules: instant, free, and never blocked by the limit or by the model being down.
  const riderText = body.messages.filter((m) => m.role === 'user').map((m) => m.content).join(' . ');
  const flags = detectRedFlags(riderText);
  if (flags.length > 0) return json(200, { reply: ruleAssessment(flags, body.locale) });

  // 2. Monthly limit: counted when a conversation starts. Safety answers above are never counted or blocked.
  if (body.newThread) {
    const q = await deps.consumeChat(userId, monthKey(now), CHATS_PER_MONTH);
    if (!q.allowed) return json(429, { error: 'limit', used: q.used, limit: CHATS_PER_MONTH, resetsOn: resetsOn(now) });
  }

  // 3. The model: up to two tries, because a reply that is malformed or states a diagnosis as fact is not shown.
  const messages = withBikeContext(body);
  let reply: Reply | null = null;
  for (let attempt = 0; attempt < 2 && !reply; attempt++) {
    let result: ModelResult;
    try {
      result = await deps.callModel({ system: SYSTEM_PROMPT, messages: attempt === 0 ? messages : [...messages, { role: 'assistant', content: '(previous answer withheld)' }, { role: 'user', content: RETRY_NOTE }], locale: body.locale });
    } catch {
      return json(503, { error: 'unavailable' });
    }
    if ('refused' in result) return json(503, { error: 'unavailable' });
    const parsed = parseModelReply(result.text);
    if (parsed && !hasDefinitiveClaim(replyText(parsed))) reply = parsed;
  }
  if (!reply) return json(502, { error: 'bad_output' });

  // 4. Post-check: if the answer itself talks about a dangerous fault, it becomes "stop_now" whatever the model chose.
  const outFlags = detectRedFlags(replyText(reply));
  if (reply.type === 'assessment' && outFlags.length > 0) reply = escalate(reply, outFlags.map((f) => f.id));
  return json(200, { reply });
}
