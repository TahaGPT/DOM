import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import en from '../en/common.json';
import ur from '../ur/common.json';

/**
 * Every fixed text key written as t('a.b.c') in the app must exist in English and Urdu. A missing key shows the raw key
 * on screen (or is spoken out loud), and unit tests with a stand-in translator never notice.
 */
const SRC = join(__dirname, '../..');
const files: string[] = [];
const walk = (dir: string) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) {
      if (f !== '__tests__' && f !== 'node_modules') walk(p);
    } else if (/\.tsx?$/.test(f)) files.push(p);
  }
};
walk(SRC);

const has = (tree: unknown, key: string): boolean => {
  let node: unknown = tree;
  for (const part of key.split('.')) {
    if (node == null || typeof node !== 'object') return false;
    node = (node as Record<string, unknown>)[part];
    if (node === undefined) return false;
  }
  return true;
};
// plural keys exist as key_one / key_other
const exists = (tree: unknown, key: string) => has(tree, key) || has(tree, `${key}_one`) || has(tree, `${key}_other`);

describe('text keys used in the app exist', () => {
  const used = new Map<string, string>();
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\bt\(\s*'([a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+)'/g)) used.set(m[1]!, f.replace(SRC + '/', ''));
  }
  it('found keys to check', () => expect(used.size).toBeGreaterThan(300));
  it('every key exists in English', () => {
    const missing = [...used].filter(([k]) => !exists(en, k)).map(([k, f]) => `${k}  (${f})`);
    expect(missing).toEqual([]);
  });
  it('every key exists in Urdu', () => {
    const missing = [...used].filter(([k]) => !exists(ur, k)).map(([k, f]) => `${k}  (${f})`);
    expect(missing).toEqual([]);
  });
});
