import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const dir = path.join(__dirname, '..');
const sources = readdirSync(dir).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => ({ f, src: readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '') }));

describe('Family beacon privacy', () => {
  it('nothing here sends anything to analytics or error reporting (phone numbers and positions stay out of them)', () => {
    for (const { f, src } of sources) expect({ f, hit: /analytics|sentry|track\(|captureException|captureMessage/i.test(src) }).toEqual({ f, hit: false });
  });
  it('nothing logs: no console output of numbers or positions', () => {
    for (const { f, src } of sources) expect({ f, hit: /console\.(log|info|warn|error)/.test(src) }).toEqual({ f, hit: false });
  });
  it('no server messaging: nothing here asks the server to send a text, and starting never sends phone numbers anywhere but the phone', () => {
    const all = sources.map((s) => s.src).join('\n');
    expect(all).not.toMatch(/functions\.invoke/);
    expect(all).not.toMatch(/beacon-notify/);
    const api = sources.find((s) => s.f === 'api.ts')!.src;
    expect(api).toMatch(/recipients\.map\(\(r\) => \(\{ name: r\.name \}\)\)/);
  });
});
