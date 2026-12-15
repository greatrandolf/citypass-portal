// Shared Playwright helpers for the ci-location-live-view web check. Local dev server + local emulators only.
const { chromium } = require('/Users/fullscale/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const fs = require('fs');
const S = '/private/tmp/claude-502/s/300695753205/scratchpad';
const SHOTS = process.env.SHOTS || '/Users/fullscale/Desktop/cp-agents/citypass-portal/docs/features/ci-location-live-view/screenshots';
const BASE = process.env.QA_BASE || 'http://localhost:8097';

async function open({ width = 1440, height = 900, scheme = 'light' } = {}) {
  const creds = JSON.parse(fs.readFileSync(`${S}/qa-creds.json`, 'utf8'));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
  // Record print() calls instead of opening the system dialog.
  await ctx.addInitScript(() => {
    window.__printCalls = 0;
    window.__printHtml = '';
    window.print = () => {
      window.__printCalls += 1;
      window.__printHtml = document.body.innerText.slice(-2000);
    };
  });
  const page = await ctx.newPage();
  const net = { all: [], nominatim: [], photo: [], listen: [] };
  page.on('request', (r) => {
    const u = r.url();
    net.all.push(u);
    if (/nominatim/i.test(u)) net.nominatim.push(u);
    if (u.includes('getVendorLocationPhoto')) net.photo.push({ t: Date.now(), u });
    if (u.includes('Firestore/Listen/channel')) net.listen.push({ t: Date.now(), method: r.method(), u, body: (r.postData() || '').slice(0, 600) });
  });
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 250)); });

  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 300000 });
  await page.waitForTimeout(1500);
  if (await page.getByTestId('login-email').isVisible().catch(() => false)) {
    await page.getByTestId('login-email').fill(creds.email);
    await page.getByTestId('login-password').fill(creds.password);
    await page.getByTestId('login-submit').click();
    await page.waitForTimeout(4000);
  }
  await page.goto(`${BASE}/vendors`, { waitUntil: 'load' });
  await page.getByTestId('queue-search').waitFor({ timeout: 90000 });
  await page.waitForTimeout(2500);
  return { browser, ctx, page, net, errs };
}

async function search(page, q) {
  await page.getByTestId('queue-search').fill(q);
  await page.waitForTimeout(1500);
}
async function openEditor(page, id) {
  const toggle = page.getByTestId(`edit-toggle-${id}`);
  await toggle.scrollIntoViewIfNeeded();
  await toggle.click();
  const panel = page.getByTestId(`edit-panel-${id}`);
  await panel.waitFor({ timeout: 15000 });
  await page.waitForTimeout(1000);
  return panel;
}
const rect = (loc) => loc.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom, cy: r.y + r.height / 2 }; });
const vendors = () => JSON.parse(fs.readFileSync(`${S}/qa3/qa-lv-vendors.json`, 'utf8'));
const allIds = { echo: "CEB-VND-2026-3860", foxtrot: "CEB-VND-2026-3861", hotel: "CEB-VND-2026-3862", india: "CEB-VND-2026-3863", juliet: "CEB-VND-2026-3864" };
module.exports = { allIds, open, search, openEditor, rect, vendors, SHOTS, S, BASE };
