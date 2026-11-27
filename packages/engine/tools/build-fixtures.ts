/** Regenerates packages/engine/fixtures/{gps,sensors}/*.json from src/sim/generate.ts. Run: pnpm build:fixtures */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gpsFixtures, sensorFixtures, traceLength } from '../src/sim/generate.ts';

const root = path.join(import.meta.dirname, '..', 'fixtures');
for (const f of gpsFixtures()) {
  mkdirSync(path.join(root, 'gps'), { recursive: true });
  writeFileSync(path.join(root, 'gps', `${f.name}.json`), JSON.stringify(f) + '\n');
  console.log(`✓ gps/${f.name}.json  ${f.fixes.length} fixes · ${(traceLength(f.fixes) / 1000).toFixed(1)} km · ${Math.round(f.fixes.at(-1)!.t / 60000)} min`);
}
for (const f of sensorFixtures()) {
  mkdirSync(path.join(root, 'sensors'), { recursive: true });
  writeFileSync(path.join(root, 'sensors', `${f.name}.json`), JSON.stringify(f) + '\n');
  console.log(`✓ sensors/${f.name}.json  ${f.motion.length} samples · expect ${f.expect}`);
}
