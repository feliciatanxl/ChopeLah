/**
 * Browser regression checks against the HTTP API / production bundle, using the
 * locally installed Chrome/Edge (set CHROME_PATH if needed).
 *
 *   API_BASE_URL=http://127.0.0.1:3001 node scripts/ui-regressions.mjs http://127.0.0.1:4174 [screenshots]
 */
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://127.0.0.1:4174';
const shots = process.argv[3] ?? 'screenshots';
const apiBase = process.env.API_BASE_URL ?? 'http://127.0.0.1:3001';
mkdirSync(shots, { recursive: true });
const exe = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
].find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath: exe });
const failures = [];
const consoleErrors = [];
const ok = (m) => console.log(`✓ ${m}`);
const fail = (m) => {
  failures.push(m);
  console.log(`✗ ${m}`);
};
const check = (cond, m) => (cond ? ok(m) : fail(m));

const FORBIDDEN_RE =
  /demo controls|demonstration build|demonstration access|demo sample data|reset demo|246810|demo\.edu\.sg|mock \(in-browser\)|local api test/i;

async function newPage(width, height, role) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  if (role) {
    const res = await fetch(`${apiBase}/__local-auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: role }),
    });
    if (!res.ok) throw new Error(`Local auth failed for ${role} (${res.status})`);
    const data = await res.json();
    await ctx.addInitScript(
      ({ user, token }) => {
        localStorage.setItem('chopelah-http-session', JSON.stringify({ state: { user, token: null, authSource: 'cognito-pkce' }, version: 0 }));
        sessionStorage.setItem('chopelah-pkce-tokens', JSON.stringify({ accessToken: token, expiresAt: Date.now() + 3600_000 }));
      },
      { user: data.user, token: data.token },
    );
  }
  const page = await ctx.newPage();
  page.on('pageerror', (e) => consoleErrors.push(`${width}px ${e.message}`));
  page.on('requestfailed', (r) => r.failure()?.errorText !== 'net::ERR_ABORTED' && consoleErrors.push(`${width}px request failed: ${r.url()} (${r.failure()?.errorText})`));
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(`${width}px ${m.text().split('\n')[0]}`));
  return { page, ctx };
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/* 1. Homepage search suggestions ------------------------------------------------ */
for (const [w, h] of [
  [1440, 900],
  [1280, 900],
]) {
  const { page, ctx } = await newPage(w, h);
  await page.goto(base + '/');
  await page.waitForLoadState('networkidle');
  const input = page.getByRole('combobox', { name: 'Equipment' });
  await input.click();
  await input.fill('camera');
  const options = page.locator('[role="listbox"][aria-label="Suggestions"] [role="option"]');
  await options.first().waitFor();
  const n = await options.count();
  check(n >= 4, `${w}px: ${n} suggestions for “camera”`);
  const fourth = options.nth(3);
  await fourth.scrollIntoViewIfNeeded();
  const box = await fourth.boundingBox();
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[role="option"]')?.id ?? null, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  check(hit === (await fourth.getAttribute('id')), `${w}px: fourth suggestion is reachable by pointer`);
  if (w === 1440) await page.screenshot({ path: join(shots, `fix-search-open@${w}.png`) });
  const name4 = (await fourth.locator('span.font-semibold').textContent()).trim();
  await fourth.click();
  await page.waitForURL(/\/equipment\//);
  check(await page.getByRole('heading', { level: 1, name: name4 }).waitFor({ timeout: 5000 }).then(() => true, () => false), `${w}px: clicking the fourth result opens “${name4}”`);

  await page.goto(base + '/');
  await input.click();
  await input.fill('camera');
  await options.first().waitFor();
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('ArrowDown');
  const activeId = await input.getAttribute('aria-activedescendant');
  check(activeId === (await options.nth(3).getAttribute('id')), `${w}px: ArrowDown ×4 highlights the fourth option (aria-activedescendant)`);
  await page.keyboard.press('ArrowUp');
  check((await input.getAttribute('aria-activedescendant')) === (await options.nth(2).getAttribute('id')), `${w}px: ArrowUp moves back`);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/equipment\//);
  check(await page.getByRole('heading', { level: 1, name: name4 }).waitFor({ timeout: 5000 }).then(() => true, () => false), `${w}px: Enter opens the highlighted option`);
  await page.goto(base + '/');
  await input.click();
  await input.fill('camera');
  await options.first().waitFor();
  await page.keyboard.press('Escape');
  check((await input.getAttribute('aria-expanded')) === 'false', `${w}px: Escape closes the list`);
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/browse\?q=camera/);
  ok(`${w}px: Enter without a highlight searches the catalogue`);
  await ctx.close();
}

/* 1b. Dates are kept when opening a suggestion */
{
  const { page, ctx } = await newPage(1440, 900);
  await page.goto(base + '/');
  await page.waitForLoadState('networkidle');
  await page.locator('form[role="search"]').getByRole('button', { name: /Collect/ }).click();
  const days = page.locator('[role="dialog"][aria-label="Choose loan dates"] .rdp-day:not(.rdp-disabled) button');
  await days.nth(1).click();
  await days.nth(2).click();
  await page.keyboard.press('Escape');
  const input = page.getByRole('combobox', { name: 'Equipment' });
  await input.click();
  await input.fill('camera');
  await page.locator('[role="option"]').first().click();
  await page.waitForURL(/\/equipment\/.+\?start=\d{4}-\d{2}-\d{2}&end=\d{4}-\d{2}-\d{2}/);
  ok('Selected dates are carried into the equipment page');
  await ctx.close();
}

/* 2. Staff dashboard counts match the sidebar ----------------------------------- */
{
  const { page, ctx } = await newPage(1440, 900, 'staff-ravi');
  await page.goto(`${base}/staff`);
  await page.waitForLoadState('networkidle');
  const kpi = await page.locator('[aria-label$="items in the approval queue"]').textContent();
  const side = await page.locator('nav[aria-label="Staff"] a[href="/staff/approvals"] span[title]').textContent();
  check(kpi.trim() === side.trim(), `Approval queue: dashboard ${kpi.trim()} = sidebar ${side.trim()}`);
  check(await page.getByRole('link', { name: /\d+ extensions?/ }).first().isVisible(), 'Requests and extensions are listed separately with links');
  await page.screenshot({ path: join(shots, 'fix-staff-dashboard@1440.png') });
  await ctx.close();
}

/* 3. Auth screens & absence of demonstration UI -------------------------------- */
for (const [path, label] of [
  ['/sign-in', 'Sign in'],
  ['/account-setup', 'Account setup'],
  ['/forgot-password', 'Forgot password'],
  ['/staff/settings', 'Staff settings'],
]) {
  const isStaff = path.startsWith('/staff');
  const { page, ctx } = await newPage(1440, 900, isStaff ? 'staff-ravi' : null);
  await page.goto(base + path);
  await page.waitForLoadState('networkidle');
  const text = await page.locator('body').innerText();
  check(!FORBIDDEN_RE.test(text), `${label}: zero forbidden demonstration text`);
  check((await page.getByRole('button', { name: /Demo controls/i }).count()) === 0, `${label}: no demo button`);
  await ctx.close();
}

/* 4. Layout & responsive overflow checks across all 9 required viewports ------- */
for (const w of [1920, 1440, 1280, 1024, 768, 430, 390, 375, 320]) {
  const h = w < 600 ? 844 : 900;
  for (const [path, role] of [
    ['/', null],
    ['/browse', null],
    ['/equipment/sony-a6400', null],
    ['/sign-in', null],
    ['/app', 'stu-felicia'],
    ['/staff', 'staff-ravi'],
  ]) {
    const { page, ctx } = await newPage(w, h, role);
    await page.goto(base + path);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(300);
    const o = await overflow(page);
    check(o <= 1, `${w}px: no horizontal overflow on ${path} (${o}px)`);
    const text = await page.locator('body').innerText();
    check(!FORBIDDEN_RE.test(text), `${w}px ${path}: no demo copy`);
    await ctx.close();
  }
}

/* 5. Mobile date picker + category artwork + equipment page ------------------- */
for (const [w, h] of [
  [430, 932],
  [390, 844],
]) {
  const { page, ctx } = await newPage(w, h);
  await page.goto(base + '/');
  await page.waitForTimeout(900);
  const mascot = await page.locator('[aria-label^="Chope, the ChopeLah"] svg').first().boundingBox();
  const search = await page.locator('form[role="search"] button[type="submit"]').boundingBox();
  check(mascot && mascot.y + mascot.height * 0.6 < h, `${w}px: mascot visible in the first viewport`);
  check(search && search.y + search.height <= h, `${w}px: search button visible in the first viewport`);
  await ctx.close();
}

for (const w of [1440, 1280, 430, 390]) {
  const { page, ctx } = await newPage(w, 900);
  await page.goto(base + '/');
  await page.locator('#cat-title').scrollIntoViewIfNeeded();
  await page.waitForTimeout(700);
  const tiles = page.locator('[data-tile-text]');
  const n = await tiles.count();
  let crossings = 0;
  for (let i = 0; i < n; i += 1) {
    const link = tiles.nth(i).locator('xpath=..');
    for (const hover of [false, true]) {
      if (hover) {
        await link.hover();
        await page.waitForTimeout(550);
      }
      const r = await link.evaluate((el) => {
        const t = el.querySelector('[data-tile-text]').getBoundingClientRect();
        const im = el.querySelector('[data-tile-art]').getBoundingClientRect();
        return !(im.left >= t.right || im.right <= t.left || im.top >= t.bottom || im.bottom <= t.top);
      });
      if (r) crossings += 1;
    }
  }
  check(crossings === 0, `${w}px: category artwork never crosses the tile text (rest + hover, ${n} tiles)`);
  await ctx.close();
}

{
  const { page, ctx } = await newPage(390, 844);
  await page.goto(base + '/equipment/canon-r50');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Chope This Item' }).click();
  const sheet = page.getByRole('dialog', { name: 'Choose your dates' });
  await sheet.waitFor();
  const days = sheet.locator('.rdp-day:not(.rdp-disabled) button');
  await days.nth(1).click();
  await days.nth(2).click();
  check(await sheet.getByText(/units free for/).waitFor({ timeout: 5000 }).then(() => true, () => false), '390px: date sheet shows availability for the chosen range');
  await page.keyboard.press('Escape');
  await ctx.close();
}

await browser.close();
if (consoleErrors.length) {
  console.log('\nConsole errors:');
  for (const e of consoleErrors) console.log(' -', e);
}
if (failures.length || consoleErrors.length) {
  console.log(`\nFailed: ${failures.length} checks, ${consoleErrors.length} console errors.`);
  process.exit(1);
}
console.log('\nAll UI regression assertions passed.');
