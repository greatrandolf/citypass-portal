// AC38: Add Vendor - typed address, no map icon, issued vendor has no pin.
const { open, search, openEditor, SHOTS, S } = require('./pw-common.cjs');
const fs = require('fs');
(async () => {
  const { browser, page, net, errs } = await open({ width: 1440, height: 900 });
  const issueBodies = [];
  page.on('request', (r) => { if (r.url().includes('/issueVendor')) issueBodies.push(r.postData() || ''); });
  await page.getByTestId('add-vendor').click();
  await page.getByTestId('add-vendor-dialog').waitFor();
  await page.waitForTimeout(1500);
  const addr = page.getByTestId('input-business-address');
  // Any button / map affordance inside the address field?
  const wrap = addr.locator('xpath=ancestor::*[.//*[@data-testid="input-business-address"]][1]');
  const dialog = page.getByTestId('add-vendor-dialog');
  const info = {
    addrTag: await addr.evaluate((el) => el.tagName),
    addrReadOnly: await addr.evaluate((el) => el.readOnly ?? null),
    mapButtonsInDialog: await dialog.locator('[aria-label="View business location"], [aria-label="Pick location on map"], [aria-label*="location" i][role="button"]').count(),
    pickTexts: await page.getByText(/Pick location on map|Use this location|Remove pin/).count(),
    locationOnIcons: await dialog.evaluate((el) => (el.innerText.match(/location_on|location-on/g) || []).length),
  };
  const fieldBox = await addr.evaluate((el) => { let n = el; for (let i = 0; i < 4 && n.parentElement; i++) n = n.parentElement; return { html: n.innerHTML.length, buttons: n.querySelectorAll('[role="button"],button').length }; });
  info.addressAncestorButtons = fieldBox.buttons;
  console.log('add form:', JSON.stringify(info));
  const name = `QA LV Vendor Golf ${Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join('')}`;
  await page.getByTestId('input-name').fill(name);
  await page.getByTestId('input-association').click();
  await page.waitForTimeout(500);
  await page.getByTestId('input-association-option-QACI').click();
  await page.waitForTimeout(300);
  await page.getByTestId('input-business-type').fill('Dry goods');
  await addr.click();
  await addr.pressSequentially('QA Typed Street 7, Carbon Market', { delay: 10 });
  await page.getByTestId('input-phone').fill('09170006002');
  await page.waitForTimeout(500);
  console.log('typed address value:', await addr.inputValue());
  await page.screenshot({ path: `${SHOTS}/ac38-add-vendor-typed-address.png` });
  const btn = page.getByTestId('issue-id');
  console.log('issue btn disabled/aria:', await btn.getAttribute('aria-disabled'), await btn.isEnabled());
  await btn.click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/ac38-debug-after-click.png` });
  await page.waitForTimeout(8000);
  console.log('fn requests:', JSON.stringify(net.all.filter((u) => u.includes(':5001')).map((u) => u.split('/').pop())));
  const dtext = await page.getByTestId('add-vendor-dialog').innerText().catch(() => '');
  console.log('dialog error-like lines:', JSON.stringify(dtext.split('\n').filter((l) => /Enter|may only|Select|required|invalid|can't|could not/i.test(l))));
  console.log('issue error:', await page.getByTestId('issue-error').innerText().catch(() => null));
  console.log('add dialog still visible:', await page.getByTestId('add-vendor-dialog').isVisible().catch(() => false));
  const body = issueBodies[0] || '';
  console.log('issueVendor request has businessLocation key:', /businessLocation/.test(body), 'has businessAddress:', /QA Typed Street 7/.test(body));
  await page.screenshot({ path: `${SHOTS}/ac38-after-issue.png` });
  if (await page.getByTestId('add-vendor-dialog').isVisible().catch(() => false)) await page.keyboard.press('Escape');
  await search(page, name);
  const toggles = await page.$$eval('[data-testid^="edit-toggle-"]', (els) => els.map((e) => e.getAttribute('data-testid').replace('edit-toggle-', '')));
  console.log('found rows', toggles);
  const id = toggles[0];
  fs.writeFileSync(`${S}/qa-lv-golf.json`, JSON.stringify({ id, name }));
  await openEditor(page, id);
  const pa = page.getByTestId('edit-business-address');
  await pa.scrollIntoViewIfNeeded();
  const helper = await page.getByTestId(`edit-panel-${id}`).innerText();
  console.log('editor shows no-location helper:', helper.includes('No location yet · set with CI Location'), 'badge present:', await page.getByTestId('edit-location-source').count());
  console.log('editor address value:', await pa.inputValue(), 'readOnly:', await pa.evaluate((el) => el.readOnly));
  await page.mouse.move(700, 600); await page.mouse.wheel(0, -150); await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/ac38-editor-no-location.png` });
  console.log('nominatim requests:', net.nominatim.length);
  console.log('errors', JSON.stringify(errs.filter((e) => !/404/.test(e)).slice(0, 5)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
