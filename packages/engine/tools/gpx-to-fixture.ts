/** Convert a recorded GPX ride into a GPS fixture. Usage: pnpm gpx-to-fixture <in.gpx> <name> ["description"] */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gpxToFixture } from '../src/sim/gpx.ts';

const [input, name, description = 'Recorded ride'] = process.argv.slice(2);
if (!input || !name || !/^[a-z0-9-]+$/.test(name)) {
  console.error('usage: gpx-to-fixture <in.gpx> <kebab-name> ["description"]');
  process.exit(1);
}
const fixture = gpxToFixture(readFileSync(input, 'utf8'), name, description);
const out = path.join(import.meta.dirname, '..', 'fixtures', 'gps', `${name}.json`);
writeFileSync(out, JSON.stringify(fixture) + '\n');
console.log(`✓ ${out} (${fixture.fixes.length} fixes)`);
