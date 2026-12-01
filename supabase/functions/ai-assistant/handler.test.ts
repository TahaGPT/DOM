import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FREE_CHATS_PER_MONTH, handle, monthKey, parseBody, resetsOn, withBikeContext, type Deps, type ModelResult } from './handler.ts';
import { hasDefinitiveClaim, OUTPUT_SCHEMA, parseModelReply } from './schema.ts';

const bike = { make: 'Honda', model: 'CD70', engineCc: 70, odometerKm: 12843, recentServices: [{ type: 'oil', doneOn: '2026-11-01' }] };
const req = (body: unknown, method = 'POST') => new Request('https://x/ai', { method, headers: { 'content-type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body) : undefined });
const msg = (text: string, extra: object = {}) => ({ locale: 'en', newThread: true, bike, messages: [{ role: 'user', content: text }], ...extra });

const question = JSON.stringify({ type: 'question', question: 'When does it vibrate?', options: ['Accelerating', 'Braking', 'Both', 'Not sure'], urgency: 'check_soon', areas: [], self_checks: [], provider_type: 'none', reminder_type: 'none' });
const assessment = (over: object = {}) => JSON.stringify({ type: 'assessment', question: '', options: [], urgency: 'check_soon', areas: [{ title: 'Tyre balance', why: 'Unbalanced wheels can cause vibration at speed.' }], self_checks: ['Check tyre pressure'], provider_type: 'tyre', reminder_type: 'tyres', ...over });

function deps(over: Partial<Deps> & { replies?: ModelResult[] } = {}): Deps & { calls: number; quota: string[] } {
  const replies = [...(over.replies ?? [{ text: question }])];
  const d: Deps & { calls: number; quota: string[] } = {
    calls: 0,
    quota: [],
    getUserId: over.getUserId ?? (async () => 'u1'),
    consumeChat: over.consumeChat ?? (async (u, m) => { d.quota.push(`${u}:${m}`); return { allowed: true, used: 1 }; }),
    callModel: over.callModel ?? (async () => { d.calls++; return replies.shift() ?? replies[replies.length - 1] ?? { text: question }; }),
    now: () => new Date('2026-12-15T10:00:00Z'),
  };
  return d;
}
const call = async (d: Deps, body: unknown, method = 'POST') => { const r = await handle(req(body, method), d); return { status: r.status, json: (await r.json()) as Record<string, any> }; };

describe('access and input', () => {
  it('only POST', async () => assert.equal((await call(deps(), msg('x'), 'GET')).status, 405));
  it('signed-out callers are refused before anything else happens', async () => {
    const d = deps({ getUserId: async () => null });
    assert.equal((await call(d, msg('my bike vibrates'))).status, 401);
    assert.equal(d.calls, 0);
  });
  it('bad input is refused: no bike, no messages, wrong order, too long, too many', async () => {
    for (const b of [{}, { ...msg('x'), bike: {} }, { ...msg('x'), messages: [] }, { ...msg('x'), messages: [{ role: 'assistant', content: 'hi' }] },
      msg('x'.repeat(1001)), { ...msg('x'), messages: Array.from({ length: 15 }, () => ({ role: 'user', content: 'a' })) }, { ...msg('x'), messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }] }]) {
      assert.equal((await call(deps(), b)).status, 400, JSON.stringify(b).slice(0, 80));
    }
  });
  it('the bike context goes into the first message, not the system prompt', () => {
    const b = parseBody(msg('it vibrates'))!;
    const m = withBikeContext(b);
    assert.match(m[0]!.content, /Bike: Honda CD70\nEngine: 70 cc\nOdometer: about 12843 km\nRecent services: oil \(2026-11-01\)\nLanguage code: en\n\nRider: it vibrates/);
  });
});

describe('danger is handled by rules, not the model', () => {
  it('brakes failing → stop_now from rules, no model call, no quota used', async () => {
    const d = deps();
    const r = await call(d, msg('my brakes failed on the hill'));
    assert.equal(r.status, 200);
    assert.deepEqual([r.json.reply.urgency, r.json.reply.source, r.json.reply.flags], ['stop_now', 'rules', ['brakes']]);
    assert.equal(d.calls, 0);
    assert.deepEqual(d.quota, []);
    assert.deepEqual(r.json.reply.self_checks, []);
  });
  it('is not blocked by the monthly limit', async () => {
    const d = deps({ consumeChat: async () => ({ allowed: false, used: 5 }) });
    assert.equal((await call(d, msg('petrol is leaking'))).status, 200);
  });
  it('still works when the model is down', async () => {
    const d = deps({ callModel: async () => { throw new Error('down'); } });
    assert.equal((await call(d, msg('smoke from the engine'))).json.reply.urgency, 'stop_now');
  });
  it('a danger mentioned in an EARLIER message still counts later', async () => {
    const d = deps();
    const b = { ...msg('x'), messages: [{ role: 'user', content: 'handlebars wobble at speed' }, { role: 'assistant', content: 'When?' }, { role: 'user', content: 'above 70' }] };
    assert.equal((await call(d, b)).json.reply.urgency, 'stop_now');
  });
  it('Urdu text gets Urdu copy', async () => {
    const r = await call(deps(), msg('بریک فیل ہو گئے', { locale: 'ur' }));
    assert.match(r.json.reply.areas[0].title, /بریک/);
  });
  it('a tyre blowout points to a tyre shop; brakes to a mechanic', async () => {
    assert.equal((await call(deps(), msg('tyre blowout on the highway'))).json.reply.provider_type, 'tyre');
    assert.equal((await call(deps(), msg('brakes failed'))).json.reply.provider_type, 'mechanic');
  });
});

describe('monthly limit', () => {
  it('a new conversation uses one of the 5 free chats for that month', async () => {
    const d = deps();
    await call(d, msg('it vibrates'));
    assert.deepEqual(d.quota, ['u1:2026-12']);
  });
  it('a follow-up in the same conversation costs nothing', async () => {
    const d = deps();
    await call(d, msg('it vibrates', { newThread: false }));
    assert.deepEqual(d.quota, []);
  });
  it('the 6th is refused with the reset date, and the model is not called', async () => {
    const d = deps({ consumeChat: async () => ({ allowed: false, used: FREE_CHATS_PER_MONTH }) });
    const r = await call(d, msg('it vibrates'));
    assert.equal(r.status, 429);
    assert.deepEqual([r.json.error, r.json.limit, r.json.resetsOn], ['limit', 5, '2027-01-01']);
    assert.equal(d.calls, 0);
  });
  it('month helpers', () => {
    assert.equal(monthKey(new Date('2026-12-31T23:59:00Z')), '2026-12');
    assert.equal(resetsOn(new Date('2026-12-15T00:00:00Z')), '2027-01-01');
    assert.equal(resetsOn(new Date('2026-03-01T00:00:00Z')), '2026-04-01');
  });
});

describe('model answers', () => {
  it('a question is passed through', async () => {
    const r = await call(deps(), msg('my bike vibrates'));
    assert.deepEqual([r.status, r.json.reply.type, r.json.reply.options.length], [200, 'question', 4]);
  });
  it('an assessment is passed through with its source marked "model"', async () => {
    const r = await call(deps({ replies: [{ text: assessment() }] }), msg('vibrates above 60'));
    assert.deepEqual([r.json.reply.type, r.json.reply.urgency, r.json.reply.source, r.json.reply.provider_type], ['assessment', 'check_soon', 'model', 'tyre']);
  });
  it('malformed output is retried once, then the second answer is used', async () => {
    const d = deps({ replies: [{ text: 'not json' }, { text: assessment() }] });
    const r = await call(d, msg('vibrates'));
    assert.equal(r.json.reply.type, 'assessment');
    assert.equal(d.calls, 2);
  });
  it('a definitive diagnosis or flat reassurance is not shown: retried, then a clear failure', async () => {
    const bad = assessment({ areas: [{ title: 'Wheel bearing', why: 'The problem is your wheel bearing, it is definitely worn.' }] });
    const d = deps({ replies: [{ text: bad }, { text: bad }] });
    const r = await call(d, msg('vibrates'));
    assert.deepEqual([r.status, r.json.error], [502, 'bad_output']);
    assert.equal(d.calls, 2);
  });
  it('invalid twice → bad_output, never a half answer', async () => {
    const r = await call(deps({ replies: [{ text: '{}' }, { text: '[]' }] }), msg('vibrates'));
    assert.equal(r.status, 502);
  });
  it('model down or refusing → 503 "unavailable" (the app shows its fallback)', async () => {
    assert.equal((await call(deps({ callModel: async () => { throw new Error('boom'); } }), msg('vibrates'))).status, 503);
    assert.equal((await call(deps({ replies: [{ refused: true }] }), msg('vibrates'))).json.error, 'unavailable');
  });
  it('POST-CHECK: a "check_soon" answer that mentions a fuel leak is forced to stop_now, with no self-checks', async () => {
    const sneaky = assessment({ urgency: 'check_soon', areas: [{ title: 'Fuel system', why: 'There could be a fuel leak near the tank.' }], self_checks: ['Look at the tank'] });
    const r = await call(deps({ replies: [{ text: sneaky }] }), msg('the bike feels slow'));
    assert.deepEqual([r.json.reply.urgency, r.json.reply.self_checks, r.json.reply.flags], ['stop_now', [], ['fuel']]);
  });
  it('a model that says stop_now itself is left alone', async () => {
    const r = await call(deps({ replies: [{ text: assessment({ urgency: 'stop_now' }) }] }), msg('odd noise'));
    assert.equal(r.json.reply.urgency, 'stop_now');
  });
});

describe('schema', () => {
  it('every property is required and extra ones are refused (structured-output friendly)', () => {
    assert.deepEqual([...OUTPUT_SCHEMA.required].sort(), Object.keys(OUTPUT_SCHEMA.properties).sort());
    assert.equal(OUTPUT_SCHEMA.additionalProperties, false);
  });
  it('questions need 2-4 short options; assessments need 1-5 areas', () => {
    assert.equal(parseModelReply(JSON.stringify({ type: 'question', question: 'Q?', options: ['a'], urgency: 'check_soon', areas: [], self_checks: [], provider_type: 'none', reminder_type: 'none' })), null);
    assert.equal(parseModelReply(assessment({ areas: [] })), null);
    assert.equal(parseModelReply(assessment({ areas: Array.from({ length: 6 }, () => ({ title: 't', why: 'w' })) })), null);
  });
  it('unknown urgency or provider is refused; unknown reminder type becomes "none"', () => {
    assert.equal(parseModelReply(assessment({ urgency: 'fine' })), null);
    assert.equal(parseModelReply(assessment({ provider_type: 'wizard' })), null);
    assert.equal((parseModelReply(assessment({ reminder_type: 'magic' })) as { reminder_type: string }).reminder_type, 'none');
  });
  it('the definitive-claim detector catches the usual phrasings and leaves hedged text alone', () => {
    for (const t of ['The problem is your chain.', "It's definitely the clutch.", 'Nothing to worry about.', 'It is safe to keep riding.', 'Your tyre is broken.', "I'm sure it's the spark plug."]) assert.ok(hasDefinitiveClaim(t), t);
    for (const t of ['It could be the chain.', 'Worth checking the clutch cable first.', 'A mechanic can confirm.', 'Possible causes include a loose mirror.']) assert.ok(!hasDefinitiveClaim(t), t);
  });
});
