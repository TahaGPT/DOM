#!/usr/bin/env node
/**
 * Automated accessibility scan of the web build (F8.2): `pnpm a11y:web`.
 *
 *   1. exports the web build against the LOCAL Supabase stack (never the hosted project), as a dev build
 *   2. signs a test rider in through the local auth API (the documented test number and code) and gives them a profile, a bike
 *      and an emergency contact, so the screens render real states
 *   3. opens each route in headless Chrome at phone width, runs axe-core (WCAG 2.0/2.1/2.2 A and AA) and records every violation
 *   4. writes docs/evaluation/accessibility-findings.md and exits 1 if any critical or serious violation is found
 *
 * Honest scope: this is the AUTOMATED part of the D5 inspection. axe cannot judge reading order, focus order, meaningful
 * alt text, or how a screen reader actually speaks; the keyboard and TalkBack/VoiceOver passes must be done by people.
 * Flags: --skip-build (reuse dist-a11y)  --report-only (never fail)  --width=320  --routes=/a,/b
 */
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const mobile = path.resolve(here, '../..');
const root = path.resolve(mobile, '../..');
const outDir = path.join(mobile, 'dist-a11y');
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const WIDTH = Number(args.width ?? 390);
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';

/** Routes of the signed-in app (dynamic ones such as /event/[id] need seeded data and are listed as not scanned). */
const SIGNED_IN = ['/', '/rides', '/ride', '/nearby', '/you', '/garage', '/settings/contacts', '/settings/gestures', '/sos/manual', '/notifications', '/papers', '/parking', '/planner', '/planner/saved', '/family', '/people', '/you/stats', '/you/wrapped', '/dev/gallery'];
const SIGNED_OUT = ['/sign-in'];
const NOT_SCANNED = ['/event/[id]', '/event/create/*', '/place/[id]', '/sos/status/[incidentId]', '/ride/summary/[localId]', 'RideMode (sensors; manual only)'];
const only = typeof args.routes === 'string' ? args.routes.split(',') : null;

const log = (m) => console.log(m);
const sh = (cmd, a, opts = {}) => execFileSync(cmd, a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });

// ── 1. the local stack (its keys are the standard local-development ones; they are read, never printed) ──────────────────
function localStack() {
  const s = JSON.parse(sh('npx', ['supabase', 'status', '-o', 'json']));
  if (!s.API_URL || !/127\.0\.0\.1|localhost/.test(s.API_URL)) throw new Error('The local Supabase stack is not running (pnpm exec supabase start).');
  return { url: s.API_URL, anon: s.ANON_KEY ?? s.PUBLISHABLE_KEY, service: s.SERVICE_ROLE_KEY ?? s.SECRET_KEY };
}

// ── 2. build ─────────────────────────────────────────────────────────────────────────────────────────────────────────
function build(stack) {
  if (args['skip-build'] && existsSync(path.join(outDir, 'index.html'))) return log('reusing dist-a11y');
  log('exporting the web build (a few minutes)…');
  execFileSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', 'dist-a11y'], {
    cwd: mobile, stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, CI: '1', EXPO_PUBLIC_APP_ENV: 'dev', EXPO_PUBLIC_SUPABASE_URL: stack.url, EXPO_PUBLIC_SUPABASE_KEY: stack.anon, NODE_OPTIONS: '--max-old-space-size=4096' },
  });
}

// ── 3. a signed-in test rider ────────────────────────────────────────────────────────────────────────────────────────
async function api(stack, p, { method = 'POST', body, key = stack.anon, token } = {}) {
  const res = await fetch(`${stack.url}${p}`, { method, headers: { apikey: key, Authorization: `Bearer ${token ?? key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) throw new Error(`${p} → ${res.status} ${text.slice(0, 160)}`);
  return text ? JSON.parse(text) : null;
}
async function signInTestRider(stack) {
  const phone = '+923000000001';
  await api(stack, '/auth/v1/otp', { body: { phone } });
  const session = await api(stack, '/auth/v1/verify', { body: { phone, token: '123456', type: 'sms' } });
  const uid = session.user.id;
  const svc = { key: stack.service };
  await api(stack, `/rest/v1/profiles?id=eq.${uid}`, { method: 'PATCH', ...svc, body: { display_name: 'Test Rider', city: 'Islamabad', onboarded_at: new Date().toISOString() } });
  await api(stack, '/rest/v1/bikes', { ...svc, body: { user_id: uid, make: 'Honda', model: 'CG 125', year: 2021, fuel_type: 'petrol', odometer_km: 12843, is_primary: true, tank_litres: 9.5 } }).catch(() => {});
  await api(stack, '/rest/v1/emergency_contacts', { ...svc, body: { user_id: uid, name: 'Mom', phone_e164: '+923001234567', sort_order: 0, sms_enabled: true } }).catch(() => {});
  return session;
}
/** The app stores the session on the web as chunked localStorage (src/lib/secureStorage.ts). */
function storageEntries(stack, session) {
  const key = `sb-${new URL(stack.url).hostname.split('.')[0]}-auth-token`;
  const value = JSON.stringify(session);
  const CHUNK = 1800;
  const n = Math.max(1, Math.ceil(value.length / CHUNK));
  const out = { [`${key}.n`]: String(n) };
  for (let i = 0; i < n; i++) out[`${key}.${i}`] = value.slice(i * CHUNK, (i + 1) * CHUNK);
  out[`auth.onboarded.${session.user.id}`] = '1';
  return out;
}

// ── 4. serve the build as a single-page app ──────────────────────────────────────────────────────────────────────────
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
function serve() {
  const server = createServer((req, res) => {
    let file = path.join(outDir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!file.startsWith(outDir) || !existsSync(file) || statSync(file).isDirectory()) file = path.join(outDir, 'index.html');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` })));
}

// ── 5. scan ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
async function scan(browser, base, route, entries) {
  const ctx = await browser.newContext({ viewport: { width: WIDTH, height: 844 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  if (entries) await ctx.addInitScript((e) => { for (const [k, v] of Object.entries(e)) localStorage.setItem(k, v); }, entries);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  try {
    if (entries) {
      // sign-in is restored asynchronously and the route guard acts on the in-between state, so settle on Home first (the app then
      // remembers this rider is onboarded) and only then open the route being scanned
      await page.goto(`${base}/`, { waitUntil: 'load', timeout: 60_000 });
      await page.waitForSelector('[data-testid="home-screen"]', { timeout: 45_000 }).catch(() => {});
    }
    if (route !== '/' || !entries) await page.goto(`${base}${route}`, { waitUntil: 'load', timeout: 60_000 });
    await page.waitForTimeout(4500); // fonts, first data
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
    const result = await page.evaluate(async (tags) => {
      const axe = window.axe; // injected into the page by addScriptTag
      const r = await axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations', 'incomplete'] });
      const trim = (n) => ({ target: n.target.join(' '), html: n.html.slice(0, 160), why: (n.any[0] ?? n.all[0] ?? n.none[0])?.message?.slice(0, 200) ?? '' });
      return { violations: r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, url: v.helpUrl, tags: v.tags.filter((t) => /^wcag\d/.test(t)), nodes: v.nodes.length, sample: v.nodes.slice(0, 3).map(trim) })), incomplete: r.incomplete.length, version: axe.version };
    }, AXE_TAGS);
    const finalPath = new URL(page.url()).pathname;
    return { route, finalPath, redirected: finalPath !== route, ...result, errors };
  } finally {
    await ctx.close();
  }
}

const order = { critical: 0, serious: 1, moderate: 2, minor: 3 };
function report(results, meta) {
  const all = results.flatMap((r) => r.violations.map((v) => ({ ...v, route: r.route })));
  const bad = all.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  const lines = [];
  lines.push('# Accessibility findings: automated scan', '');
  lines.push(`> Generated by \`pnpm a11y:web\` on ${meta.date}. Tool: axe-core ${meta.axe} (WCAG 2.0/2.1/2.2 A and AA), headless Chrome, ${WIDTH} px wide, web build against the local stack, dev build, Reduce Motion on.`);
  lines.push('> **This is only the automated part of the D5 inspection.** axe cannot judge reading order, focus order, whether a label makes sense, or how TalkBack / VoiceOver speak a screen. The **manual keyboard pass and the TalkBack and VoiceOver passes must be done by team members** and logged in the same register (see F8.2). A clean scan is not a pass.', '');
  lines.push(`**Result: ${bad.length} critical or serious violation(s)** across ${results.length} routes; ${all.length} violation(s) in total.`, '');
  lines.push('| Route | Critical | Serious | Moderate | Minor | Needs a person (axe "incomplete") |', '|---|---|---|---|---|---|');
  for (const r of results) {
    const c = (i) => r.violations.filter((v) => v.impact === i).length;
    lines.push(`| \`${r.route}\`${r.redirected ? ` → \`${r.finalPath}\`` : ''} | ${c('critical')} | ${c('serious')} | ${c('moderate')} | ${c('minor')} | ${r.incomplete} |`);
  }
  lines.push('', `Not scanned (need seeded data, or sensors): ${NOT_SCANNED.map((x) => `\`${x}\``).join(', ')}. Scan them by hand.`, '');
  lines.push('## Violations', '');
  if (all.length === 0) lines.push('None found by axe on the scanned routes.', '');
  const byRule = new Map();
  for (const v of all) { const k = `${v.id}|${v.impact}`; (byRule.get(k) ?? byRule.set(k, []).get(k)).push(v); }
  for (const [k, list] of [...byRule].sort((a, b) => order[a[0].split('|')[1]] - order[b[0].split('|')[1]] || b[1].length - a[1].length)) {
    const [id, impact] = k.split('|');
    const first = list[0];
    lines.push(`### ${id} · ${impact}`, '', `${first.help}. WCAG: ${[...new Set(list.flatMap((v) => v.tags))].join(', ') || 'n/a'}. [rule](${first.url})`, '');
    lines.push('| Route | Elements | Example | Why |', '|---|---|---|---|');
    for (const v of list) for (const [i, smp] of v.sample.entries()) lines.push(`| \`${v.route}\` | ${i === 0 ? v.nodes : ''} | \`${smp.target.replace(/\|/g, '/').slice(0, 90)}\` | ${smp.why.replace(/\|/g, '/')} |`);
    lines.push('');
  }
  lines.push('## How each finding is logged for the D5 register', '', 'Location = route and selector above · Method = automated scan (axe-core) · Evaluator = tool run (not a team evaluation) · Effect = see the rule · WCAG = tags above · Severity: critical → 4, serious → 3, moderate → 2, minor → 1 · Status: open until fixed and re-scanned.', '');
  return { text: lines.join('\n'), bad, all };
}

// ── run ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
const stack = localStack();
build(stack);
const session = await signInTestRider(stack);
const entries = storageEntries(stack, session);
const { server, base } = await serve();
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
const results = [];
try {
  for (const route of (only ?? SIGNED_IN)) { log(`scanning ${route}`); results.push(await scan(browser, base, route, entries)); }
  if (!only) for (const route of SIGNED_OUT) { log(`scanning ${route} (signed out)`); results.push(await scan(browser, base, route, null)); }
} finally {
  await browser.close();
  server.close();
}
const rep = report(results, { date: new Date().toISOString().slice(0, 10), axe: results[0]?.version ?? '?' });
writeFileSync(path.join(root, 'docs/evaluation/accessibility-findings.md'), rep.text);
for (const r of results) console.log(`${r.route.padEnd(24)} ${r.violations.length} violation(s)${r.redirected ? `  (landed on ${r.finalPath})` : ''}${r.errors.length ? `  [page errors: ${r.errors.length}]` : ''}`);
console.log(`\n${rep.bad.length} critical/serious · ${rep.all.length} total → docs/evaluation/accessibility-findings.md`);
process.exit(rep.bad.length > 0 && !args['report-only'] ? 1 : 0);
