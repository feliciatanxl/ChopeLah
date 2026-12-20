/**
 * Visual review helper: captures real screenshots of the running app with the
 * locally installed Chrome/Edge via playwright-core (no browser download).
 *
 *   node scripts/screenshots.mjs <baseUrl> <outDir> <route>@<width>[x<height>][:full][#role] ...
 *
 * role: student | overdue | staff — seeds the demo session before loading.
 */
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].filter(Boolean);

const ROLES = { student: 'stu-felicia', overdue: 'stu-marcus', staff: 'staff-ravi' };
const apiBase = process.env.API_BASE_URL ?? 'http://127.0.0.1:3001';

const [baseUrl = 'http://localhost:5173', outDir = 'screenshots', ...shots] = process.argv.slice(2);
const executablePath = CANDIDATES.find((p) => existsSync(p));
if (!executablePath) throw new Error('No Chrome/Edge found. Set CHROME_PATH.');
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ executablePath, headless: true });
const errors = [];
for (const spec of shots) {
  const m = spec.match(/^([^@]+)@(\d+)(?:x(\d+))?(:full)?(?:#(\w+))?(?:!([\w-]+))?$/);
  if (!m) {
    console.error('Bad spec', spec);
    continue;
  }
  const [, route, w, h, full, role, tag] = m;
  const width = Number(w);
  const height = h ? Number(h) : width < 600 ? 844 : 900;
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width < 600 ? 2 : 1 });
  if (role && ROLES[role]) {
    const res = await fetch(`${apiBase}/__local-auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: ROLES[role] }),
    });
    if (res.ok) {
      const data = await res.json();
      await ctx.addInitScript(
        ({ user, token }) => {
          localStorage.setItem('chopelah-http-session', JSON.stringify({ state: { user, token: null, authSource: 'cognito-pkce' }, version: 0 }));
          sessionStorage.setItem('chopelah-pkce-tokens', JSON.stringify({ accessToken: token, expiresAt: Date.now() + 3600_000 }));
        },
        { user: data.user, token: data.token },
      );
    }
  }
  const page = await ctx.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`[${route}@${width}] ${msg.text().split('\n')[0].slice(0, 220)}`);
  });
  page.on('pageerror', (err) => errors.push(`[${route}@${width}] PAGEERROR ${err.message}`));
  await page.goto(baseUrl + route, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  if (full) {
    // Scroll through so in-view reveals and lazy images run, like a real visitor.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 500) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 90));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(600);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 1) errors.push(`[${route}@${width}] horizontal overflow ${overflow}px`);
  const name = `${(tag || route.replace(/[/?=&]+/g, '_').replace(/^_|_$/g, '') || 'home')}@${width}${role ? `-${role}` : ''}.png`;
  await page.screenshot({ path: join(outDir, name), fullPage: Boolean(full) });
  console.log('saved', name);
  await ctx.close();
}
await browser.close();
if (errors.length) {
  console.log('\nIssues:');
  errors.forEach((e) => console.log(' ', e));
}
