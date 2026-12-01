// F1.7 release guard: build a PRODUCTION Android bundle and prove the simulation harness is not in it.
// Usage: pnpm --filter @dom/mobile bundle:check:prod   (add --dev to also prove the markers DO exist in a dev build)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// strings that only exist in harness code / fixtures
const MARKERS = ['isb-murree-solo', 'simulated-lowside', 'phone-dropped-parked', 'Lead bot', 'Fall behind 1.5 km', 'dom://dev/crash', 'SIMULATION', 'Continue as test rider', 'Simulated ride'];
// proves the grep sees app strings at all (Hermes bytecode keeps string literals)
const SANITY = 'Dark or light theme';

function build(env) {
  const out = mkdtempSync(path.join(tmpdir(), `dom-bundle-${env}-`));
  execFileSync('npx', ['expo', 'export', '--platform', 'android', '--output-dir', out, '--clear'], {
    cwd: path.join(import.meta.dirname, '..'),
    env: { ...process.env, EXPO_PUBLIC_APP_ENV: env, EXPO_OFFLINE: '1' },
    shell: process.platform === 'win32',
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const files = [];
  const walk = (d) => readdirSync(d).forEach((f) => (statSync(path.join(d, f)).isDirectory() ? walk(path.join(d, f)) : files.push(path.join(d, f))));
  walk(path.join(out, '_expo'));
  const text = files.map((f) => readFileSync(f).toString('latin1')).join('\n');
  rmSync(out, { recursive: true, force: true });
  return text;
}

let failed = false;
const prod = build('prod');
if (!prod.includes(SANITY)) {
  console.error(`✗ sanity string "${SANITY}" not found: the check cannot see bundle strings`);
  process.exit(2);
}
for (const m of MARKERS) {
  if (prod.includes(m)) {
    console.error(`✗ production bundle contains harness marker "${m}"`);
    failed = true;
  }
}
if (!failed) console.log(`✓ production bundle: none of ${MARKERS.length} simulation markers present`);

if (process.argv.includes('--dev')) {
  const dev = build('dev');
  const missing = MARKERS.filter((m) => !dev.includes(m));
  if (missing.length) {
    console.error(`✗ dev bundle is missing markers ${missing.join(', ')} — the check would pass vacuously`);
    failed = true;
  } else console.log('✓ dev bundle: all markers present (the check is meaningful)');
}
process.exit(failed ? 1 : 0);
