#!/usr/bin/env node
/**
 * Plays the production build from title to ending in real Chrome with a simple autopilot that uses real key presses.
 *   npm run build && npm run smoke
 * Flags: --mobile (phone-sized touch viewport), --shots=dir (save screenshots), --ff=1 (real time; default 4x fast-forward)
 * The build is served from a sub-folder, the way GitHub Pages serves a project site.
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

const mobile = process.argv.includes('--mobile');
const ff = Number(process.argv.find((a) => a.startsWith('--ff='))?.slice(5) ?? 4);
const shots = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
if (shots) await mkdir(shots, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const BASE = '/santa-over-austin/';
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (!path.startsWith(BASE)) { res.writeHead(404).end(); return; }
  const file = normalize(path.slice(BASE.length) || 'index.html');
  try { const body = await readFile(join('dist', file)); res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }).end(body); }
  catch { res.writeHead(404).end(); }
}).listen(0);
await new Promise((r) => server.once('listening', r));

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } });
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('pageerror', (e) => problems.push(e.message));
page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
page.on('request', (r) => { if (!r.url().startsWith('http://localhost') && !/^(data|blob):/.test(r.url())) problems.push(`external request ${r.url()}`); });
const snap = async (name) => { if (shots) await page.screenshot({ path: join(shots, `${mobile ? 'm-' : ''}${name}.png`) }); };

const t0 = Date.now();
await page.goto(`http://localhost:${server.address().port}${BASE}?debug&ff=${ff}`);
await page.waitForFunction(() => window.__ready, null, { timeout: 60000 });
console.log(`loaded in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
await page.waitForTimeout(2500); await snap('00-title');
await page.getByRole('button', { name: 'Start Delivering' }).click();
await page.waitForTimeout(400); await snap('01-start');

const state = () => page.evaluate(() => {
  const g = window.__game, d = g.hud.dest, f = g.flight.pos;
  return { mode: g.mode, dir: g.hud.dir, ready: g.hud.ready, id: d?.id, dist: d ? Math.hypot(d.x - f.x, d.z - f.z) : 0, done: g.done.size, score: g.score, t: g.playT, q: g.engine.quality };
});
const held = new Set();
const hold = async (want) => {
  for (const k of [...held]) if (!want.has(k)) { held.delete(k); await page.keyboard.up(k); }
  for (const k of want) if (!held.has(k)) { held.add(k); await page.keyboard.down(k); }
};
let last = -1, s = await state();
const deadline = Date.now() + 8 * 60_000;
while (s.mode === 'play' && Date.now() < deadline) {
  const want = new Set(), x = Math.sin(s.dir), y = Math.cos(s.dir);
  if (x > 0.38) want.add('KeyD'); if (x < -0.38) want.add('KeyA'); if (y > 0.38) want.add('KeyW'); if (y < -0.38) want.add('KeyS');
  await hold(want);
  if (s.ready) { await snap(`${String(s.done + 2).padStart(2, '0')}-${s.id}`); await page.keyboard.press('Space'); }
  await page.waitForTimeout(Math.max(30, 110 / ff));
  s = await state();
  if (s.done !== last) { last = s.done; console.log(`${s.t.toFixed(0).padStart(4)}s  ${s.done} delivered  score ${s.score}  quality ${s.q}`); }
}
await hold(new Set());
if (s.mode !== 'special') problems.push(`expected the Cotton Street sequence, got "${s.mode}" with ${s.done} delivered`);
for (const [i, ms] of [1500, 2000, 3000, 3000].entries()) { await page.waitForTimeout(ms / ff); await snap(`20-cotton-${i}`); }
await page.getByRole('heading', { name: 'Merry Christmas, Austin!' }).waitFor({ timeout: 20000 });
await page.waitForTimeout(4000 / ff); await snap('30-ending');
await page.getByRole('button', { name: 'Play Again' }).click();
await page.waitForTimeout(1000);
s = await state();
if (s.mode !== 'play' || s.done !== 0) problems.push('Play Again did not restart cleanly');
await browser.close(); server.close();
if (problems.length) { console.error('PROBLEMS\n' + [...new Set(problems)].join('\n')); process.exit(1); }
console.log('Full playthrough OK, no console errors, no external requests.');
