import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Papers never leave the phone: no module of this feature, and no papers screen, may reach Supabase, analytics, Sentry or fetch. */
const dir = join(__dirname, '..');
const files = [
  ...readdirSync(dir).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f)),
  ...readdirSync(join(dir, '../../app/papers')).map((f) => join(dir, '../../app/papers', f)),
];

describe('papers privacy', () => {
  it('found the files to check', () => expect(files.length).toBeGreaterThanOrEqual(8));
  it.each(files.map((f) => [f.replace(/.*src\//, ''), f]))('%s has no network, analytics or sharing code', (_n, f) => {
    const src = readFileSync(f, 'utf8');
    expect(src).not.toMatch(/@\/lib\/supabase|@\/lib\/analytics|@\/lib\/sentry|from '@sentry|\bfetch\(|XMLHttpRequest|expo-sharing|Share\.share|track\(/);
  });
});
