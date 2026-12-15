// Portal web: sign in (local emulator QA account), open the row editors of the synthetic QA vendors.
const { chromium } = require('/Users/fullscale/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const fs = require('fs');
const S = '/private/tmp/claude-502/s/300695753205/scratchpad';
const creds = JSON.parse(fs.readFileSync(`${S}/qa-creds.json`, 'utf8'));
const V = JSON.parse(fs.readFileSync(`${S}/qa-vendors.json`, 'utf8'));
const SHOTS = '/Users/fullscale/Desktop/cp-agents/citypass-portal/docs/features/ci-location-verification/screenshots';
const BASE = 'http://localhost:8095';
const scheme = process.argv[2] || 'light';
const width = Number(process.argv[3] || 1440), height = Number(process.argv[4] || 900);
const tag = `${scheme}-${width}`;
const step = process.argv[5] || 'view';

const log = (...a) => console.log(...a);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 250)); });
  let photoCalls = 0;
  let failPhoto = false;
  let delayPhoto = 0;
  await page.route('**/getVendorLocationPhoto', async (route) => {
    photoCalls += 1;
    if (delayPhoto) await new Promise((r) => setTimeout(r, delayPhoto));
    if (failPhoto) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { status: 'UNAVAILABLE', message: 'qa injected' } }) });
    return route.continue();
  });

  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 240000 });
  await page.waitForTimeout(1500);
  if (await page.getByTestId('login-email').isVisible().catch(() => false)) {
    await page.getByTestId('login-email').fill(creds.email);
    await page.getByTestId('login-password').fill(creds.password);
    await page.getByTestId('login-submit').click();
    await page.waitForTimeout(4000);
  }
  await page.goto(`${BASE}/vendors`, { waitUntil: 'load' }); await page.getByTestId('queue-search').waitFor({ timeout: 60000 });
  await page.waitForTimeout(3000);
  const search = page.getByTestId('queue-search');
  await search.fill('QA CI Vendor');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/portal-${tag}-queue.png` });

  async function openEditor(id) {
    const toggle = page.getByTestId(`edit-toggle-${id}`);
    await toggle.scrollIntoViewIfNeeded();
    await toggle.click();
    await page.waitForTimeout(1500);
    const panel = page.getByTestId(`edit-panel-${id}`);
    await panel.waitFor({ timeout: 10000 });
    return panel;
  }
  async function closeEditor(id) {
    await page.getByTestId(`edit-toggle-${id}`).click();
    await page.waitForTimeout(800);
  }
  async function shotBadge(name, id) {
    const addr = page.locator(`[data-testid="edit-panel-${id}"]`);
    const badge = page.getByTestId('edit-location-source');
    if (await badge.count()) {
      await badge.first().scrollIntoViewIfNeeded();
      const box = await badge.first().boundingBox();
      await page.screenshot({ path: `${SHOTS}/portal-${tag}-${name}.png`, clip: { x: 0, y: Math.max(0, box.y - 260), width, height: Math.min(height, 520) } });
    } else {
      await addr.screenshot({ path: `${SHOTS}/portal-${tag}-${name}.png` }).catch(async () => page.screenshot({ path: `${SHOTS}/portal-${tag}-${name}.png` }));
    }
  }
  async function badgeState() {
    const b = page.getByTestId('edit-location-source');
    return {
      present: await b.count(),
      badge: await page.getByTestId('edit-location-source-badge').innerText().catch(() => null),
      text: await page.getByTestId('edit-location-source-text').innerText().catch(() => null),
      photoBtn: await page.getByTestId('edit-location-source-photo').count(),
      warning: await page.getByTestId('edit-location-source-warning').innerText().catch(() => null),
    };
  }

  if (step === 'view') {
    // AC39: no pin → nothing
    await openEditor(V.none);
    log('none:', JSON.stringify(await badgeState()));
    await shotBadge('ac39-no-pin', V.none);
    await closeEditor(V.none);
    // AC39: portal pin
    await openEditor(V.portal);
    log('portal:', JSON.stringify(await badgeState()));
    await shotBadge('ac39-set-in-portal', V.portal);
    await closeEditor(V.portal);
    // AC37: on site
    await openEditor(V.onSite);
    log('onSite:', JSON.stringify(await badgeState()));
    await shotBadge('ac37-verified-on-site', V.onSite);
    // AC38: dialog with a slow load (loading state), then the photo
    delayPhoto = 2500;
    await page.getByTestId('edit-location-source-photo').click();
    await page.waitForTimeout(600);
    log('loading visible:', await page.getByTestId('edit-location-source-dialog-loading').isVisible().catch(() => false));
    await page.screenshot({ path: `${SHOTS}/portal-${tag}-ac38-dialog-loading.png` });
    await page.getByTestId('edit-location-source-dialog-photo').waitFor({ timeout: 15000 });
    await page.waitForTimeout(800);
    log('photo visible:', await page.getByTestId('edit-location-source-dialog-photo').isVisible());
    const img = page.locator('[data-testid="edit-location-source-dialog-photo"] img');
    log('img src prefix:', (await img.first().getAttribute('src').catch(() => ''))?.slice(0, 30), 'natural:', await img.first().evaluate((el) => `${el.naturalWidth}x${el.naturalHeight}`).catch(() => 'n/a'));
    await page.screenshot({ path: `${SHOTS}/portal-${tag}-ac38-dialog-photo.png` });
    log('dialog title:', await page.getByTestId('edit-location-source-dialog').innerText().catch(() => 'n/a'));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    log('dialog closed after Escape:', !(await page.getByTestId('edit-location-source-dialog').isVisible().catch(() => false)));
    // AC38 failure + Retry. The full photo is cached (staleTime Infinity), so reload the page to refetch.
    delayPhoto = 0;
    failPhoto = true;
    await page.reload({ waitUntil: 'load' }); await page.getByTestId('queue-search').waitFor({ timeout: 60000 });
    await page.waitForTimeout(2500);
    await page.getByTestId('queue-search').fill('QA CI Vendor');
    await page.waitForTimeout(1200);
    await openEditor(V.onSite);
    const before = photoCalls;
    await page.getByTestId('edit-location-source-photo').click();
    await page.getByTestId('edit-location-source-dialog-error').waitFor({ timeout: 20000 });
    log('error text:', await page.getByTestId('edit-location-source-dialog-error').innerText(), 'calls during failure:', photoCalls - before);
    await page.screenshot({ path: `${SHOTS}/portal-${tag}-ac38-dialog-error.png` });
    failPhoto = false;
    await page.getByRole('button', { name: 'Retry' }).click();
    await page.getByTestId('edit-location-source-dialog-photo').waitFor({ timeout: 15000 });
    await page.waitForTimeout(800);
    log('retry -> photo visible:', await page.getByTestId('edit-location-source-dialog-photo').isVisible());
    await page.screenshot({ path: `${SHOTS}/portal-${tag}-ac38-dialog-retry-ok.png` });
    await page.keyboard.press('Escape');
    // AC39: Add vendor dialog never shows a badge
    await page.getByTestId('add-vendor').click().catch(() => {});
    await page.waitForTimeout(1500);
    log('add vendor dialog badge count:', await page.getByTestId('edit-location-source').count(), 'texts:', await page.getByText('Verified on site').count(), await page.getByText('Set in portal').count());
    await page.screenshot({ path: `${SHOTS}/portal-${tag}-ac39-add-vendor.png` });
  }

  if (step === 'badge') {
    await openEditor(V.onSite);
    const addr = page.getByTestId('edit-business-address');
    await addr.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 0));
    const b = page.getByTestId('edit-location-source');
    await b.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/portal-${tag}-ac37-badge-viewport.png` });
    const box = await b.boundingBox();
    log('badge box', JSON.stringify(box), 'viewport', width);
    await page.mouse.move(200, 600); await page.mouse.wheel(0, -130); await page.waitForTimeout(700);
    log('badge box after wheel', JSON.stringify(await b.boundingBox()));
    await page.screenshot({ path: `${SHOTS}/portal-${tag}-ac37-badge-element.png` });
  }
  if (step === 'ac40') {
    await openEditor(V.delta);
    log('delta before:', JSON.stringify(await badgeState()));
    await page.getByRole('button', { name: 'View location on map' }).click();
    await page.getByTestId('edit-location-dialog-remove').waitFor({ timeout: 20000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOTS}/portal-${tag}-ac40-map-dialog.png` });
    await page.getByTestId('edit-location-dialog-remove').click();
    await page.waitForTimeout(1200);
    log('delta after remove (unsaved):', JSON.stringify(await badgeState()));
    await shotBadge('ac40-remove-warning', V.delta);
    await page.getByTestId('edit-save').scrollIntoViewIfNeeded();
    await page.getByTestId('edit-save').click();
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${SHOTS}/portal-${tag}-ac40-after-save.png` });
    if (!(await page.getByTestId(`edit-panel-${V.delta}`).isVisible().catch(() => false))) await openEditor(V.delta);
    log('delta after save:', JSON.stringify(await badgeState()));
    await shotBadge('ac40-after-save-reopened', V.delta);
  }

  log('errors:', JSON.stringify(errs.slice(0, 10), null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
