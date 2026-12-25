#!/usr/bin/env node
/**
 * Dev helper: screenshot any local URL with the installed Chrome.
 *   node scripts/shot.mjs "/viewer.html?m=landmarks/capitol&z=-160&dist=110" out.png [--size=1280x800] [--wait=1500] [--mobile] [--eval="js"]
 */
import { chromium } from 'playwright-core';
const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || true]; }));
const [path, out] = args.filter((a) => !a.startsWith('--'));
const [w, h] = String(opt.size ?? (opt.mobile ? '390x844' : '1280x800')).split('x').map(Number);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: opt.mobile ? 2 : 1, hasTouch: !!opt.mobile, isMobile: !!opt.mobile });
page.on('console', (m) => { if (['error', 'warning', 'info'].includes(m.type())) console.log(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
// no live reload while photographing: other files may be changing
await page.addInitScript(() => { window.WebSocket = class { addEventListener() {} send() {} close() {} }; });
await page.goto((opt.base ?? 'http://localhost:5199') + path, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ready, null, { timeout: 60000 }).catch(() => console.log('[shot] __ready never set'));
if (opt.eval) console.log('[eval]', JSON.stringify(await page.evaluate(String(opt.eval))));
await page.waitForTimeout(Number(opt.wait ?? 1200));
await page.screenshot({ path: out });
await browser.close();
