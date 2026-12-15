// ci-pending-status AC33 (dialog path): preview pending vendor, open Store photo dialog, synthetic CI save -> chip flips.
const { open, search, allIds } = require('./pw3.cjs');
const { execSync } = require('child_process');
const PS = '/Users/fullscale/Desktop/cp-agents/citypass-portal/docs/features/ci-pending-status/screenshots';
const log = (...a) => console.log(...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
(async () => {
  const { browser, page, net, errs } = await open({ width: 1440, height: 900 });
  const id = allIds.india;
  await search(page, 'QA LV Vendor India');
  await page.getByTestId(`queue-row-${id}`).locator('text=QA LV Vendor India').first().click();
  await page.waitForTimeout(1500);
  const st = async () => ({ chip: await page.getByTestId('card-status').innerText().catch(() => null), marker: await page.getByTestId(`pending-ci-label-${id}`).count(), dialogDetails: await page.getByTestId('preview-location-dialog-details').innerText().then((t) => t.replace(/\n/g, ' | ').slice(0, 160)).catch(() => null) });
  log('store photo disabled?', await page.getByTestId('id-card-location').getAttribute('aria-disabled'));
  await page.getByTestId('id-card-location').click();
  await page.getByTestId('preview-location-dialog').waitFor({ timeout: 15000 });
  await page.waitForTimeout(2500);
  log('before', await st(), 'no-pin pane', await page.getByTestId('preview-location-dialog-no-pin').innerText().catch(() => null));
  await page.screenshot({ path: `${PS}/ac33-dialog-before.png` });
  const queryIdx = net.all.length;
  const t0 = Date.now();
  log(execSync(`QA_SUFFIX=Kilo node seed-lv3.mjs move ${id} 10.2952 123.9021 c48fd0 "QA STORE INDIA"`, { cwd: __dirname }).toString().trim());
  let flip = null;
  for (let i = 0; i < 40; i++) { const s = await st(); if (s.chip === 'Active' && s.marker === 0) { flip = (Date.now() - t0) / 1000; break; } await page.waitForTimeout(250); }
  await page.waitForTimeout(2500);
  log('flipped after s', flip, 'after', await st());
  const fetches = net.all.slice(queryIdx).filter((u) => /runQuery|listVendors|:5001/.test(u)).map((u) => u.split('?')[0].split('/').pop());
  log('list/callable requests after save', fetches);
  await page.screenshot({ path: `${PS}/ac33-dialog-after.png` });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${PS}/ac33-after-close-queue-preview.png` });
  log('after close', await st());
  log('errors', errs.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
