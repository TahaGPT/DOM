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
  it('the rider is never made to look like they sent the start text: it opens their own messages app', () => {
    const start = sources.find((s) => s.f === 'StartBeacon.tsx')!.src;
    expect(start).toMatch(/sendFromMyPhone/);
    expect(start).not.toMatch(/functions\.invoke/);
  });
});
