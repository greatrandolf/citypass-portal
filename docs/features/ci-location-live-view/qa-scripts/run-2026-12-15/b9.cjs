// B9 (live-view) + pending-status AC33 (editor path): editor open on unverified vendor, synthetic CI save.
const { open, search, openEditor, rect, allIds } = require('./pw3.cjs');
const { execSync } = require('child_process');
const LV = '/Users/fullscale/Desktop/cp-agents/citypass-portal/docs/features/ci-location-live-view/screenshots';
const PS = '/Users/fullscale/Desktop/cp-agents/citypass-portal/docs/features/ci-pending-status/screenshots';
const log = (...a) => console.log(...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
(async () => {
  const { browser, page, net, errs } = await open({ width: 1440, height: 900 });
  const id = allIds.hotel;
  await search(page, 'QA LV Vendor Hotel');
  await openEditor(page, id);
  const panel = page.getByTestId(`edit-panel-${id}`);
  const state = async () => ({
    address: await page.getByTestId('edit-business-address').inputValue(),
    helper: ((await panel.innerText()).match(/Pinned · [0-9., ]+|No location yet[^\n]*/) || [])[0],
    badge: await page.getByTestId('edit-location-source-badge').innerText().catch(() => null),
    pendingBadge: await page.getByTestId('edit-location-source-pending').innerText().catch(() => null),
    photoBtn: await page.getByTestId('edit-location-source-photo').count(),
    queueMarker: await page.getByTestId(`pending-ci-label-${id}`).count(),
    cardStatus: await page.getByTestId('id-card-status').innerText().catch(() => null),
    storePhotoDisabled: await page.getByTestId('id-card-location').getAttribute('aria-disabled').catch(() => 'n/a'),
    contact: await page.getByTestId('edit-phone').inputValue().catch(async () => null),
  });
  const phone = panel.locator('input').filter({ hasText: '' });
  // find the contact number input by its current value
  const contact = panel.locator('input[value="09170006001"], input').nth(0);
  const tids = await panel.locator('[data-testid^="edit-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')).filter((t) => /phone|contact/i.test(t)));
  log('contact tids', tids);
  const phoneTid = tids.find((t) => !/helper|error|label/.test(t));
  const ph = page.getByTestId(phoneTid);
  await ph.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await ph.fill('09171234567');
  const st = async () => ({ ...(await state()), contact: await ph.inputValue() });
  log('before', await st());
  await page.getByTestId('edit-location-source').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${LV}/b9-editor-before-ci-save.png` });
  await page.screenshot({ path: `${PS}/ac33-editor-before.png` });
  const listenIdx = net.listen.length;
  const t0 = Date.now();
  log(execSync(`QA_SUFFIX=Kilo node seed-lv3.mjs move ${id} 10.2975 123.9012 a0d468 "QA STORE HOTEL"`, { cwd: __dirname }).toString().trim());
  let flipped = null;
  for (let i = 0; i < 40; i++) { const b = await page.getByTestId('edit-location-source-badge').innerText().catch(() => ''); if (/Verified on site/.test(b)) { flipped = (Date.now() - t0) / 1000; break; } await page.waitForTimeout(250); }
  await page.waitForTimeout(2500);
  log('flipped after s', flipped, 'after', await st());
  log('listen after save', net.listen.slice(listenIdx).map((l) => ({ remove: /removeTarget/.test(l.body), add: /addTarget/.test(l.body) })).filter((x) => x.remove || x.add));
  await page.getByTestId('edit-location-source').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${LV}/b9-editor-after-ci-save.png` });
  await page.screenshot({ path: `${PS}/ac33-editor-after.png` });
  log('nominatim', net.nominatim.length, 'errors', errs.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
