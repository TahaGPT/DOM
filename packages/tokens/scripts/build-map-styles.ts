/** Writes assets/map/dom-dark.json and dom-sun.json from the tokens. Run: npm run build:map */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { mapStyle } from '../src/map/style.ts';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../assets/map');
mkdirSync(out, { recursive: true });
for (const theme of ['dark', 'sun'] as const) {
  const file = path.join(out, `dom-${theme}.json`);
  writeFileSync(file, JSON.stringify(mapStyle(theme), null, 2) + '\n');
  console.log(`✓ ${path.relative(process.cwd(), file)}`);
}
