/**
 * Browser regression checks for the Part 1 refinement, using the locally
 * installed Chrome/Edge (set CHROME_PATH if needed).
 *
 *   node scripts/ui-regressions.mjs http://localhost:4173 [screenshots]
 *
 * Covers: homepage search suggestions (pointer + keyboard, dates kept),
 * double-lending block in the staff handover dialog, approval-queue counts,
 * mobile hero composition, category artwork vs text, equipment summary above
 * the fold, the mobile date picker, Demo menu placement and 320px overflow.
 */
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:4173';
const shots = process.argv[3] ?? 'screenshots';
mkdirSync(shots, { recursive: true });
const exe = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath: exe });
const failures = [];
const consoleErrors = [];
const ok = (m) => console.log(`✓ ${m}`);
const fail = (m) => {
  failures.push(m);
  console.log(`✗ ${m}`);
};
const check = (cond, m) => (cond ? ok(m) : fail(m));

async function newPage(width, height, role) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => consoleErrors.push(`${width}px ${e.message}`));
  // ERR_ABORTED = request cancelled by our own navigation, not a broken asset.
  page.on('requestfailed', (r) => r.failure()?.errorText !== 'net::ERR_ABORTED' && consoleErrors.push(`${width}px request failed: ${r.url()} (${r.failure()?.errorText})`));
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(`${width}px ${m.text().split('\n')[0]}`));
  await page.goto(base);
  await page.evaluate((uid) => {
    localStorage.removeItem('chopelah-demo-db');
    if (uid) localStorage.setItem('chopelah-demo-session', JSON.stringify({ state: { userId: uid }, version: 0 }));
    else localStorage.removeItem('chopelah-demo-session');
  }, role ?? null);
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
  const input = page.getByRole('combobox', { name: 'Equipment' });
  await input.click();
  await input.fill('camera');
  const options = page.locator('[role="listbox"][aria-label="Suggestions"] [role="option"]');
  await options.first().waitFor();
  const n = await options.count();
  check(n >= 4, `${w}px: ${n} suggestions for “camera”`);
  // The fourth option must be the element actually under the pointer (not covered or clipped).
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

  // Keyboard: ArrowDown ×4 + Enter opens the 4th item; Enter with nothing highlighted searches.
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

/* 2. Double lending blocked in the staff UI ------------------------------------- */
{
  const { page, ctx } = await newPage(1440, 900, 'staff-ravi');
  await page.goto(base + '/staff');
  // Give Marcus's overdue GoPro unit a ready booking for Daniel today (the reviewer's scenario).
  const { blockedId, tag } = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('chopelah-demo-db'));
    const db = raw.state.db;
    const out = db.loans.find((l) => l.userId === 'stu-marcus' && l.equipmentId === 'gopro-hero12' && l.status === 'on_loan');
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore' }).format(new Date());
    const b = structuredClone(out);
    Object.assign(b, { id: 'CL-DOUBLE', userId: 'stu-daniel', status: 'ready', start: today, end: today, collection: null, history: [{ status: 'pending', at: new Date().toISOString(), by: 'Daniel Koh', note: 'Request submitted' }] });
    db.loans.unshift(b);
    localStorage.setItem('chopelah-demo-db', JSON.stringify(raw));
    return { blockedId: b.id, tag: db.units.find((u) => u.id === out.unitId).assetTag };
  });
  await page.goto(`${base}/staff/loans/${blockedId}`);
  await page.getByText('Handover blocked').waitFor();
  await page.getByRole('button', { name: 'Hand over' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText(new RegExp(`${tag} is still on loan to Marcus Lim`)).waitFor();
  await dialog.getByText('Student card checked and all accessories handed over').click();
  check(await dialog.getByRole('button', { name: 'Confirm handover' }).isDisabled(), 'Handover to a second borrower is blocked while the unit is still out');
  check(await dialog.getByRole('link', { name: 'Reallocate to another unit' }).isVisible(), 'Reallocation is offered from the blocked dialog');
  await page.screenshot({ path: join(shots, 'fix-handover-blocked@1440.png') });
  const active = await page.evaluate((t) => {
    const db = JSON.parse(localStorage.getItem('chopelah-demo-db')).state.db;
    const u = db.units.find((x) => x.assetTag === t);
    return db.loans.filter((l) => l.unitId === u.id && l.status === 'on_loan').length;
  }, tag);
  check(active === 1, `Still exactly one active loan for ${tag}`);

  /* 3. Dashboard counts match the sidebar */
  await page.goto(`${base}/staff`);
  const kpi = await page.locator('[aria-label$="items in the approval queue"]').textContent();
  const side = await page.locator('nav[aria-label="Staff"] a[href="/staff/approvals"] span[title]').textContent();
  check(kpi.trim() === side.trim(), `Approval queue: dashboard ${kpi.trim()} = sidebar ${side.trim()}`);
  check(await page.getByRole('link', { name: /\d+ extensions?/ }).first().isVisible(), 'Requests and extensions are listed separately with links');
  await page.screenshot({ path: join(shots, 'fix-staff-dashboard@1440.png') });
  await ctx.close();
}

/* 4. Layout checks at several widths -------------------------------------------- */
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
  const status = await page.locator('[aria-label^="Chope, the ChopeLah"] p.truncate').nth(1).evaluate((el) => el.scrollWidth <= el.clientWidth);
  check(status, `${w}px: hero status label is not truncated`);
  await page.screenshot({ path: join(shots, `fix-home@${w}.png`) });
  check((await overflow(page)) <= 1, `${w}px: no horizontal overflow on home`);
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
  if (w === 430) await page.screenshot({ path: join(shots, `fix-categories@${w}.png`) });
  await ctx.close();
}

{
  const { page, ctx } = await newPage(1440, 900);
  await page.goto(base + '/equipment/sony-a6400');
  await page.waitForTimeout(600);
  const h1 = await page.getByRole('heading', { level: 1 }).boundingBox();
  const avail = await page.getByText('Available today').boundingBox();
  const cal = await page.locator('aside .rdp-root').boundingBox();
  check(h1.y + h1.height < 900 && avail.y + avail.height < 900, '1440px: model name and availability above the fold');
  check(cal.y < 900, '1440px: calendar visible beside the summary');
  check((await page.getByRole('tab', { name: 'Close-up' }).count()) === 0, 'No duplicate cropped thumbnail for a single image');
  check(await page.getByRole('tab', { name: 'In the box' }).isVisible(), '“In the box” kept');
  await page.screenshot({ path: join(shots, 'fix-equipment@1440.png') });
  await ctx.close();
}
{
  const { page, ctx } = await newPage(1280, 900);
  await page.goto(base + '/equipment/sony-a6400');
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(shots, 'fix-equipment@1280.png') });
  await ctx.close();
}

/* 5. Mobile date picker + focus ------------------------------------------------- */
{
  const { page, ctx } = await newPage(390, 844);
  await page.goto(base + '/equipment/canon-r50');
  await page.getByRole('button', { name: 'Chope This Item' }).click();
  const sheet = page.getByRole('dialog', { name: 'Choose your dates' });
  await sheet.waitFor();
  const days = sheet.locator('.rdp-day:not(.rdp-disabled) button');
  await days.nth(1).click();
  await days.nth(2).click();
  check(await sheet.getByText(/units free for/).waitFor({ timeout: 5000 }).then(() => true, () => false), '390px: date sheet shows availability for the chosen range');
  await page.screenshot({ path: join(shots, 'fix-mobile-datepicker@390.png') });
  await page.keyboard.press('Escape');
  await ctx.close();
}
{
  const { page, ctx } = await newPage(1440, 900);
  await page.goto(base + '/');
  await page.bringToFront();
  await page.locator('body').click({ position: { x: 5, y: 600 } });
  let focus = null;
  for (let i = 0; i < 3; i += 1) {
    await page.keyboard.press('Tab');
    focus = await page.evaluate(() => {
      const a = document.activeElement;
      return { tag: a.tagName, fv: a.matches(':focus-visible'), outline: getComputedStyle(a).outlineStyle };
    });
  }
  check(focus.tag !== 'BODY' && focus.fv && focus.outline !== 'none', `Keyboard focus is visible (${focus.tag}, outline ${focus.outline})`);
  await ctx.close();
}

/* 6. Demo menu lives in the header; 320px overflow -------------------------------- */
{
  const { page, ctx } = await newPage(1440, 900, 'staff-ravi');
  await page.goto(base + '/staff/inventory');
  const demo = page.getByRole('button', { name: /Demo controls/ });
  const inHeader = await demo.evaluate((el) => Boolean(el.closest('header')));
  check(inHeader, 'Demo control is in the header, not floating over content');
  await demo.click();
  check(await page.getByRole('menuitem', { name: /Reset demo data/ }).isVisible(), 'Demo menu still offers reset');
  await page.keyboard.press('Escape');
  await ctx.close();
}
for (const [path, role] of [
  ['/', null],
  ['/browse', null],
  ['/equipment/sony-a6400', null],
  ['/sign-in', null],
  ['/app', 'stu-felicia'],
  ['/staff', 'staff-ravi'],
  ['/staff/approvals', 'staff-ravi'],
]) {
  const { page, ctx } = await newPage(320, 700, role);
  await page.goto(base + path);
  await page.waitForTimeout(500);
  const o = await overflow(page);
  check(o <= 1, `320px: no horizontal overflow on ${path} (${o}px)`);
  await ctx.close();
}

await browser.close();
if (consoleErrors.length) {
  console.log('\nConsole errors:');
  consoleErrors.forEach((e) => console.log('  ', e));
}
console.log(failures.length || consoleErrors.length ? `\n${failures.length} check(s) failed, ${consoleErrors.length} console error(s).` : '\nAll UI regression checks passed with no console errors.');
process.exit(failures.length || consoleErrors.length ? 1 : 0);
