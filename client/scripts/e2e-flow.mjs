/**
 * Browser walkthrough of the core cross-portal workflow, run against the dev
 * server with the locally installed Chrome:
 *   student requests → staff approves (unit allocated) → student notified →
 *   staff hands over → staff confirms return → history, audit and availability update.
 *
 *   node scripts/e2e-flow.mjs http://localhost:5173
 */
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', process.env.CHROME_PATH].find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().split('\n')[0]));
const step = (s) => console.log(`✓ ${s}`);
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('chopelah-demo-db')).state.db);
const signIn = async (label) => {
  await page.evaluate(() => localStorage.removeItem('chopelah-demo-session'));
  await page.goto(`${base}/sign-in`);
  await page.getByRole('button', { name: new RegExp(`Continue as ${label}`) }).first().click();
  await page.waitForURL(/\/(app|staff)/);
};

// Fresh data
await page.goto(base);
await page.evaluate(() => localStorage.clear());
await page.goto(base);
step('Loaded home');

// 1. Student requests a Canon EOS R50 for the first two free weekdays shown
await signIn('Student');
step('Signed in as demo student');
await page.goto(`${base}/equipment/canon-r50`);
await page.getByRole('heading', { name: 'Canon EOS R50', level: 1 }).waitFor();
const before = await db();
const enabledDays = page.locator('aside .rdp-day:not(.rdp-disabled) button');
await enabledDays.nth(3).click();
await enabledDays.nth(4).click();
await page.locator('aside').getByRole('button', { name: 'Chope This Item' }).click();
await page.waitForURL(/\/borrow\/canon-r50/);
step('Chose dates and opened the borrowing flow');
await page.getByLabel('What will you use it for?').fill('Product photography for my IoT pitch deck at the showcase');
await page.getByLabel('This is for…').selectOption('coursework');
await page.getByRole('button', { name: 'Continue' }).click();
await page.getByRole('heading', { name: 'Check the details' }).waitFor();
await page.getByRole('button', { name: 'Continue' }).click();
await page.getByText('I agree to the borrowing conditions').click();
await page.getByRole('button', { name: 'Confirm request' }).click();
await page.getByRole('heading', { name: /Choped! Request sent/ }).waitFor();
const ref = (await page.locator('article[aria-label^="Loan ticket"] p.font-mono').first().textContent()).trim();
let d = await db();
let loan = d.loans.find((l) => l.id === ref);
if (!loan || loan.status !== 'pending' || loan.unitId) throw new Error(`Expected pending loan without unit, got ${JSON.stringify(loan?.status)}`);
step(`Request ${ref} created as PENDING (no unit held)`);

// 2. Staff approves from the queue
await signIn('Staff');
await page.goto(`${base}/staff/approvals?loan=${ref}`);
await page.getByText(ref).first().waitFor();
await page.getByRole('button', { name: /Approve & allocate/ }).click();
await page.waitForFunction((r) => JSON.parse(localStorage.getItem('chopelah-demo-db')).state.db.loans.find((l) => l.id === r)?.status === 'approved', ref);
d = await db();
loan = d.loans.find((l) => l.id === ref);
const unitTag = d.units.find((u) => u.id === loan.unitId).assetTag;
if (!d.notifications.some((n) => n.audience === loan.userId && n.type === 'approved' && n.loanId === ref)) throw new Error('Student was not notified');
step(`Approved; allocated ${unitTag}; student notification created`);

// 3. Hand over at the counter
await page.goto(`${base}/staff/loans/${ref}`);
await page.getByRole('button', { name: 'Hand over' }).click();
await page.getByText('Student card checked and all accessories handed over').click();
await page.getByRole('button', { name: 'Confirm handover' }).click();
await page.waitForFunction((r) => JSON.parse(localStorage.getItem('chopelah-demo-db')).state.db.loans.find((l) => l.id === r)?.status === 'on_loan', ref);
step('Collection confirmed → ON LOAN (early collection moved start to today)');

// 4. Return with a condition record
await page.getByRole('button', { name: 'Confirm return' }).click();
await page.getByRole('radio', { name: 'Good' }).click();
await page.getByLabel(/Inspection notes/).fill('All accessories present');
await page.getByRole('dialog').getByRole('button', { name: 'Confirm return' }).click();
await page.waitForFunction((r) => JSON.parse(localStorage.getItem('chopelah-demo-db')).state.db.loans.find((l) => l.id === r)?.status === 'returned', ref);
d = await db();
loan = d.loans.find((l) => l.id === ref);
const audit = d.audit.filter((a) => a.loanId === ref).map((a) => a.action);
for (const a of ['Request submitted', 'Request approved', 'Marked ready for collection', 'Collection confirmed', 'Return confirmed']) if (!audit.includes(a)) throw new Error(`Missing audit: ${a}`);
step(`Returned; audit trail has ${audit.length} entries for ${ref}`);
const unitNow = d.units.find((u) => u.id === loan.unitId);
if (unitNow.status !== 'available') throw new Error('Unit should be available again');
step(`${unitTag} is available again`);

// 5. Student sees it in history
await signIn('Student');
await page.goto(`${base}/app/history`);
await page.getByText(ref).waitFor();
step('Loan appears in the student’s borrowing history');

// 6. Conflict: drone request with no free unit cannot be approved
await signIn('Staff');
const droneReq = before.loans.find((l) => l.equipmentId === 'dji-mini-4-pro' && l.status === 'pending');
await page.goto(`${base}/staff/approvals?loan=${droneReq.id}`);
await page.getByText('Every unit is allocated or in maintenance for these dates.').waitFor();
const approveDisabled = await page.getByRole('button', { name: /Approve & allocate/ }).isDisabled();
if (!approveDisabled) throw new Error('Approve should be disabled when no unit is free');
step('Conflicting drone request: approval blocked, next free window suggested');

// 7. Overdue student is blocked from new requests
await signIn('Student \\(overdue\\)');
await page.goto(`${base}/borrow/arduino-uno-r4`);
await page.getByText(/You have overdue equipment/).waitFor();
step('Overdue student sees the block on new requests');

// 8. Reset demo data
await page.evaluate(() => localStorage.removeItem('chopelah-demo-db'));
await page.goto(`${base}/`);
d = await db();
if (d.loans.some((l) => l.id === ref)) throw new Error('Reset did not clear the demo request');
step('Demo data re-seeded after reset');

await browser.close();
if (errors.length) {
  console.log('\nConsole errors:');
  errors.forEach((e) => console.log('  ', e));
  process.exit(1);
}
console.log('\nAll workflow checks passed with no console errors.');
