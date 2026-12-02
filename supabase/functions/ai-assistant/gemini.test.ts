import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildGeminiRequest, callGemini, DEFAULT_GEMINI_MODEL, GEMINI_SCHEMA, MAX_OUTPUT_TOKENS, parseGeminiResponse, thinkingConfig } from './gemini.ts';
import { SYSTEM_PROMPT } from './prompt.ts';

const ok = (text: string) => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] });
const fakeFetch = (status: number, body: unknown, seen: { url?: string; init?: RequestInit } = {}): typeof fetch =>
  (async (url: string | URL | Request, init?: RequestInit) => { seen.url = String(url); seen.init = init; return new Response(JSON.stringify(body), { status }); }) as typeof fetch;

describe('gemini request', () => {
  it('uses the cheapest tier by default', () => assert.match(DEFAULT_GEMINI_MODEL, /flash-lite/));
  it('maps roles (assistant → model), keeps the system prompt separate, asks for JSON in our schema, caps the output', () => {
    const r = buildGeminiRequest(DEFAULT_GEMINI_MODEL, SYSTEM_PROMPT, [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'c' }]) as any;
    assert.deepEqual(r.contents.map((c: any) => c.role), ['user', 'model', 'user']);
    assert.equal(r.systemInstruction.parts[0].text, SYSTEM_PROMPT);
    assert.equal(r.generationConfig.responseMimeType, 'application/json');
    assert.equal(r.generationConfig.maxOutputTokens, MAX_OUTPUT_TOKENS);
    assert.ok(MAX_OUTPUT_TOKENS <= 800);
  });
  it('thinking is off or minimal for every model family', () => {
    assert.deepEqual(thinkingConfig('gemini-2.5-flash-lite'), { thinkingBudget: 0 });
    assert.deepEqual(thinkingConfig('gemini-3.1-flash-lite'), { thinkingLevel: 'minimal' });
  });
  it('the schema keeps every field and drops additionalProperties', () => {
    const s = JSON.stringify(GEMINI_SCHEMA);
    assert.ok(!s.includes('additionalProperties'));
    for (const f of ['question', 'options', 'urgency', 'areas', 'self_checks', 'provider_type', 'reminder_type']) assert.ok(s.includes(`"${f}"`), f);
  });
});

describe('gemini response', () => {
  it('returns the text, skipping thought parts', () => {
    assert.deepEqual(parseGeminiResponse({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'hidden', thought: true }, { text: '{"a":1}' }] } }] }), { text: '{"a":1}' });
  });
  it('a blocked prompt or a safety stop is a refusal', () => {
    assert.deepEqual(parseGeminiResponse({ promptFeedback: { blockReason: 'SAFETY' } }), { refused: true });
    assert.deepEqual(parseGeminiResponse({ candidates: [{ finishReason: 'SAFETY' }] }), { refused: true });
    assert.deepEqual(parseGeminiResponse({}), { refused: true });
  });
});

describe('callGemini', () => {
  it('sends the key in a header, never in the URL, to the chosen model', async () => {
    const seen: { url?: string; init?: RequestInit } = {};
    const r = await callGemini({ apiKey: 'SECRET', model: 'gemini-3.1-flash-lite', fetchFn: fakeFetch(200, ok('{}'), seen) }, { system: 's', messages: [{ role: 'user', content: 'x' }] });
    assert.deepEqual(r, { text: '{}' });
    assert.ok(seen.url!.includes('models/gemini-3.1-flash-lite:generateContent'));
    assert.ok(!seen.url!.includes('SECRET'));
    assert.equal((seen.init!.headers as Record<string, string>)['x-goog-api-key'], 'SECRET');
  });
  it('falls back to the default model', async () => {
    const seen: { url?: string } = {};
    await callGemini({ apiKey: 'k', fetchFn: fakeFetch(200, ok('{}'), seen) }, { system: 's', messages: [{ role: 'user', content: 'x' }] });
    assert.ok(seen.url!.includes(DEFAULT_GEMINI_MODEL));
  });
  it('a failed call throws without the key in the message', async () => {
    await assert.rejects(callGemini({ apiKey: 'SECRET', fetchFn: fakeFetch(403, { error: { message: 'no' } }) }, { system: 's', messages: [{ role: 'user', content: 'x' }] }), (e: Error) => /gemini 403/.test(e.message) && !e.message.includes('SECRET'));
  });
});
