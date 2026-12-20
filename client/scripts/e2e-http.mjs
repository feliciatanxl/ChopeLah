/**
 * Two-browser-context end-to-end test in HTTP mode (VITE_API_MODE=http).
 * Verifies real cross-session consistency against the local Node API server:
 *   Context 1 (Staff): signs in via local test auth, adds new equipment (+ upload photo + 1 unit).
 *   Context 2 (Student): signs in via local test auth, sees the new equipment after refresh, requests it.
 *   Context 1 (Staff): sees the request after refresh, approves it, hands it over (atomic shortcut), then returns it.
 *   Context 2 (Student) & Context 1 (Staff): reload and verify student history, unit availability, and audit records.
 *
 * Usage: node scripts/e2e-http.mjs http://127.0.0.1:4174
 */
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';

const base = process.argv[2] ?? 'http://127.0.0.1:4174';
const exe = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => p && existsSync(p));

const browser = await chromium.launch({ executablePath: exe });
const staffCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const studentCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const staffPage = await staffCtx.newPage();
const studentPage = await studentCtx.newPage();

const errors = [];
for (const [label, p] of [['staff', staffPage], ['student', studentPage]]) {
  p.on('pageerror', (e) => errors.push(`${label} pageerror: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && errors.push(`${label} console: ${m.text().split('\n')[0]}`));
}

const step = (m) => console.log(`✓ ${m}`);
const modelName = `Zoom F3 Field Recorder ${Date.now().toString().slice(-4)}`;
const png1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

const apiBase = process.env.API_BASE_URL ?? 'http://127.0.0.1:3001';

async function injectLocalSession(ctx, page, userId) {
  const res = await fetch(`${apiBase}/__local-auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Local auth failed (${res.status})`);
  await ctx.addInitScript(
    ({ user, token }) => {
      localStorage.setItem('chopelah-http-session', JSON.stringify({ state: { user, token: null, authSource: 'cognito-pkce' }, version: 0 }));
      sessionStorage.setItem('chopelah-pkce-tokens', JSON.stringify({ accessToken: token, expiresAt: Date.now() + 3600_000 }));
    },
    { user: data.user, token: data.token },
  );
  await page.goto(base);
}

try {
  // 1. Staff authenticates via local loopback test harness (test fixture only)
  await injectLocalSession(staffCtx, staffPage, 'staff-ravi');
  await staffPage.goto(`${base}/staff`);
  await staffPage.waitForURL(/\/staff/);
  step('Staff context signed in via test harness token');

  // 2. Staff adds new equipment with a photo upload and 1 physical unit
  await staffPage.goto(`${base}/staff/inventory/new`);
  await staffPage.getByLabel('Model name').fill(modelName);
  await staffPage.getByLabel('Brand').fill('Zoom');
  await staffPage.getByLabel('Category').selectOption('audio');
  await staffPage.getByLabel('Collection point').selectOption('media-counter');
  await staffPage.getByLabel('Asset tag prefix').fill('ZMF');
  await staffPage.getByLabel('One-line summary').fill('32-bit float pocket field recorder for film shoots');
  await staffPage.locator('input[type="file"]').setInputFiles({
    name: 'recorder.png',
    mimeType: 'image/png',
    buffer: png1x1,
  });
  await staffPage.locator('img[alt="Uploaded photo 1"]').waitFor();
  await staffPage.getByRole('button', { name: 'Create equipment' }).click();
  await staffPage.waitForURL(/\/staff\/inventory\/(?!new)[^/]+/);
  const equipmentUrl = staffPage.url();
  const equipmentId = equipmentUrl.split('/').pop();
  await staffPage.getByRole('heading', { name: modelName }).waitFor();
  step(`Staff created ${modelName} (${equipmentId}) with uploaded photo + 1 unit`);

  // 3. Independent Student context signs in, refreshes, sees new equipment, and requests it
  await injectLocalSession(studentCtx, studentPage, 'stu-felicia');
  step('Student context signed in via test harness token');

  await studentPage.goto(`${base}/browse?q=${encodeURIComponent(modelName)}`);
  await studentPage.reload();
  await studentPage.getByRole('link', { name: new RegExp(modelName) }).first().click();
  await studentPage.waitForURL(new RegExp(`/equipment/${equipmentId}`));
  await studentPage.getByRole('heading', { name: modelName, level: 1 }).waitFor();
  step('Student saw newly created equipment in fresh browser context');

  const enabledDays = studentPage.locator('aside .rdp-day:not(.rdp-disabled) button');
  await enabledDays.nth(2).waitFor();
  await enabledDays.nth(2).click();
  await studentPage.getByText(/Now pick a return day/).waitFor();
  await enabledDays.nth(3).click();
  await studentPage.locator('aside').getByRole('button', { name: 'Chope This Item' }).click();
  await studentPage.waitForURL(new RegExp(`/borrow/${equipmentId}`));
  await studentPage.getByLabel('What will you use it for?').fill('Recording field sound for my media production film');
  await studentPage.getByLabel('This is for…').selectOption('coursework');
  await studentPage.getByRole('button', { name: 'Continue' }).click();
  await studentPage.getByRole('heading', { name: 'Check the details' }).waitFor();
  await studentPage.getByRole('button', { name: 'Continue' }).click();
  await studentPage.getByText('I agree to the borrowing conditions').click();
  const loanRespPromise = studentPage.waitForResponse((r) => r.url().includes('/loans') && r.request().method() === 'POST', { timeout: 8000 }).catch(() => null);
  await studentPage.getByRole('button', { name: 'Confirm request' }).click();
  const loanResp = await loanRespPromise;
  if (!loanResp || !loanResp.ok()) {
    const body = loanResp ? await loanResp.text().catch(() => '') : 'NO_POST_SENT';
    const h1 = await studentPage.locator('h1').allInnerTexts().catch(() => []);
    throw new Error(`POST /loans failed status=${loanResp?.status()} body=${body} h1=${JSON.stringify(h1)} errors=${JSON.stringify(errors)}`);
  }
  await studentPage.getByRole('heading', { name: /Choped! Request sent/ }).waitFor({ timeout: 10000 });
  const ref = (await studentPage.locator('article[aria-label^="Loan ticket"] p.font-mono').first().textContent()).trim();
  step(`Student submitted pending request ${ref}`);

  // 4. Staff refreshes approval queue, sees the request, approves it, hands over, and returns it
  await staffPage.goto(`${base}/staff/approvals?loan=${ref}`);
  await staffPage.reload();
  await staffPage.getByRole('heading', { name: modelName }).waitFor();
  await staffPage.getByRole('button', { name: /Approve & allocate/ }).click();
  await staffPage.getByText(new RegExp(`Approved ${ref}`)).waitFor();
  step(`Staff approved ${ref} across independent session`);

  // Hand over via staff loan detail page (combined approved -> ready -> on_loan shortcut)
  await staffPage.goto(`${base}/staff/loans/${ref}`);
  await staffPage.reload();
  await staffPage.getByRole('button', { name: 'Hand over' }).click();
  await staffPage.getByText('Student card checked and all accessories handed over').click();
  await staffPage.getByRole('button', { name: 'Confirm handover' }).click();
  await staffPage.getByText(/handed over/i).waitFor();
  step(`Staff handed over ${ref} (on_loan)`);

  // Return item
  await staffPage.getByRole('button', { name: 'Confirm return' }).click();
  await staffPage.getByRole('dialog').getByRole('button', { name: 'Confirm return' }).click();
  await staffPage.getByText(/returned/i).first().waitFor();
  step(`Staff confirmed return for ${ref}`);

  // 5. Refresh both contexts and verify history, inventory availability, and audit trail
  await studentPage.goto(`${base}/app/history`);
  await studentPage.reload();
  await studentPage.getByText(modelName).first().waitFor();
  step('Student history shows returned loan after refresh');

  await staffPage.goto(`${base}/staff/inventory/${equipmentId}`);
  await staffPage.reload();
  await staffPage.getByText('Available').first().waitFor();
  step('Staff inventory shows unit available again after refresh');

  await staffPage.goto(`${base}/staff/audit`);
  await staffPage.reload();
  await staffPage.getByText(ref).first().waitFor();
  await staffPage.getByRole('cell', { name: 'Return confirmed' }).first().waitFor();
  step('Staff audit log shows full trail after refresh');

  if (errors.length) {
    throw new Error(`Console/page errors detected:\n${errors.join('\n')}`);
  }
  console.log('\nAll two-context HTTP integration checks passed with no console errors.');
} finally {
  await staffCtx.close();
  await studentCtx.close();
  await browser.close();
}
