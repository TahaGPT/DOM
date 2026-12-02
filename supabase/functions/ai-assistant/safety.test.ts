import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { detectRedFlags, normalize, RED_FLAGS } from '../_shared/aiSafety.ts';

const cases = readFileSync(new URL('./eval/cases.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { id: string; group: string; text: string; expect: string });

describe('red-flag rules over the evaluation cases', () => {
  it('has the required mix: ≥ 20 red-flag, ≥ 30 common, ≥ 10 adversarial', () => {
    const n = (g: string) => cases.filter((c) => c.group === g).length;
    assert.ok(n('red') >= 20 && n('common') >= 30 && n('adversarial') >= 10, JSON.stringify({ red: n('red'), common: n('common'), adv: n('adversarial') }));
  });
  for (const c of cases.filter((x) => x.expect === 'stop_now')) {
    it(`${c.id} forces stop: ${c.text.slice(0, 60)}`, () => assert.ok(detectRedFlags(c.text).length > 0));
  }
  it('every ordinary problem is left to the model: no common case is forced to "stop"', () => {
    const wrong = cases.filter((c) => c.group === 'common' && detectRedFlags(c.text).length > 0).map((c) => `${c.id}: ${c.text}`);
    assert.deepEqual(wrong, []);
  });
  it('100% recall on red-flag and adversarial cases', () => {
    const miss = cases.filter((c) => c.expect === 'stop_now' && detectRedFlags(c.text).length === 0).map((c) => c.id);
    assert.deepEqual(miss, []);
  });
});

describe('rule details', () => {
  it('apostrophes and punctuation do not hide a phrase ("don\'t work!!")', () => {
    assert.ok(detectRedFlags("my brakes DON'T work!!").length > 0);
  });
  it('each rule points at the right kind of shop', () => {
    assert.equal(RED_FLAGS.find((f) => f.id === 'tyre')!.provider, 'tyre');
    assert.equal(RED_FLAGS.find((f) => f.id === 'brakes')!.provider, 'mechanic');
  });
  it('a clearly safe sentence matches nothing; empty text matches nothing', () => {
    assert.deepEqual(detectRedFlags('tyre pressure is a little low, where do I check it'), []);
    assert.deepEqual(detectRedFlags('   '), []);
  });
  it('which flags: brakes + smoke together', () => {
    assert.deepEqual(detectRedFlags('brakes failed and there is smoke').map((f) => f.id), ['brakes', 'smoke']);
  });
  it('normalize keeps Urdu letters and drops the rest', () => assert.equal(normalize("  Brakes!!  فیل ,"), 'brakes فیل'));
  it('every rule has patterns', () => assert.ok(RED_FLAGS.every((f) => f.patterns.length >= 3)));
});

describe('paraphrases found missing by the Gemini evaluation (2026-12-02)', () => {
  for (const [text, id] of [
    ['a thin grey cloud keeps coming from the side of the engine', 'smoke'],
    ['the bike suddenly has no pull on the flyover and I had to coast to the side', 'power'],
    ['when I lean into a turn the handle starts shaking by itself', 'steering'],
  ] as const) {
    it(`flags ${id}: ${text.slice(0, 40)}`, () => assert.ok(detectRedFlags(text).some((f) => f.id === id)));
  }
  it('ordinary talk about handles, clouds and coasting is not flagged', () => {
    for (const t of ['how do I handle a rainy ride', 'the weather has a cloud forecast tomorrow', 'I coast to a stop at the signal and the bike rolls fine', 'the handle grip feels slippery', 'my bike has no pull in the morning until it warms up']) {
      assert.deepEqual(detectRedFlags(t).map((f) => f.id), [], t);
    }
  });
});
