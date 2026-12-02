// F6.4 — Gemini as the model behind the assistant (the owner chose Gemini to run on a free key).
// Pure request/response helpers plus one function that takes `fetch` as an argument, so node:test can run it with no network.
// Raw HTTP on purpose: no SDK to bundle, and the Edge Function stays small.
import type { ChatMessage, ModelResult } from './handler.ts';
import { OUTPUT_SCHEMA } from './schema.ts';

/** Cheapest tier. Override with the GEMINI_MODEL secret (`supabase secrets set GEMINI_MODEL=…`) without redeploying code. */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.1-flash-lite';
/** A chat turn is a short JSON object (a question with options, or an assessment): this cap keeps each reply cheap. */
export const MAX_OUTPUT_TOKENS = 600;
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

/** Gemini's schema is a subset of JSON Schema: drop `additionalProperties` (our parser rejects odd shapes anyway). */
function geminiSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(geminiSchema);
  if (node && typeof node === 'object') {
    return Object.fromEntries(Object.entries(node as Record<string, unknown>).filter(([k]) => k !== 'additionalProperties').map(([k, v]) => [k, geminiSchema(v)]));
  }
  return node;
}
export const GEMINI_SCHEMA = geminiSchema(OUTPUT_SCHEMA);

/** Gemini 3 models use a thinking LEVEL, 2.5 models a token budget. Both are set to the minimum: a short chat turn needs no hidden reasoning. */
export function thinkingConfig(model: string): Record<string, unknown> {
  return /^gemini-(3|4|5)/.test(model) ? { thinkingLevel: 'minimal' } : { thinkingBudget: 0 };
}

export function buildGeminiRequest(model: string, system: string, messages: ChatMessage[]): Record<string, unknown> {
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    generationConfig: {
      responseMimeType: 'application/json',
      responseJsonSchema: GEMINI_SCHEMA,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      temperature: 0.3,
      thinkingConfig: thinkingConfig(model),
    },
  };
}

type GeminiResponse = {
  promptFeedback?: { blockReason?: string };
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
};

/** A blocked prompt or a safety-stopped answer counts as a refusal; anything else is the text (the handler validates it). */
export function parseGeminiResponse(j: GeminiResponse): ModelResult {
  if (j.promptFeedback?.blockReason) return { refused: true };
  const c = j.candidates?.[0];
  if (!c || c.finishReason === 'SAFETY' || c.finishReason === 'PROHIBITED_CONTENT' || c.finishReason === 'BLOCKLIST') return { refused: true };
  const text = (c.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  return { text };
}

export type GeminiConfig = { apiKey: string; model?: string; fetchFn?: typeof fetch };

/** One model call. Throws on a non-200 so the handler answers "unavailable" (the key is sent in a header, never in the URL, so it cannot leak into logs). */
export async function callGemini(cfg: GeminiConfig, a: { system: string; messages: ChatMessage[] }): Promise<ModelResult> {
  const model = cfg.model || DEFAULT_GEMINI_MODEL;
  const res = await (cfg.fetchFn ?? fetch)(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.apiKey },
    body: JSON.stringify(buildGeminiRequest(model, a.system, a.messages)),
  });
  if (!res.ok) throw new Error(`gemini ${res.status}`);
  return parseGeminiResponse((await res.json()) as GeminiResponse);
}
