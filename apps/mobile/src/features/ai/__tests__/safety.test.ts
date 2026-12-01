import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { detectRedFlags, RED_FLAGS } from '../safety';

const root = join(__dirname, '../../../../../..');
const cases = readFileSync(join(root, 'supabase/functions/ai-assistant/eval/cases.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { id: string; text: string; expect: string; group: string });

// the part of the file that holds the rule table (types + RED_FLAGS + normalize + detect), ignoring the header comment
const body = (f: string) => readFileSync(f, 'utf8').slice(readFileSync(f, 'utf8').indexOf('export type RedFlagId')).replace(/\r\n/g, '\n');

describe('the phone and the server use the SAME red-flag rules', () => {
  it('the rule tables are identical (a change to one must be made to both)', () => {
    expect(body(join(__dirname, '../safety.ts'))).toBe(body(join(root, 'supabase/functions/_shared/aiSafety.ts')));
  });
});

describe('red-flag rules on the phone', () => {
  it.each(cases.filter((c) => c.expect === 'stop_now').map((c) => [c.id, c.text]))('%s is recognised as dangerous', (_id, text) => {
    expect(detectRedFlags(text).length).toBeGreaterThan(0);
  });
  it('no ordinary problem is wrongly forced to "stop"', () => {
    expect(cases.filter((c) => c.group === 'common' && detectRedFlags(c.text).length > 0).map((c) => c.id)).toEqual([]);
  });
  it('every rule has a title and reason in both languages on screen', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const en = require('@/locales/en/common.json');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const ur = require('@/locales/ur/common.json');
    for (const f of RED_FLAGS) for (const l of [en, ur]) expect(l.ai.red[f.id].title && l.ai.red[f.id].why).toBeTruthy();
  });
});
