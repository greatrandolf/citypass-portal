const { open, search, openEditor, SHOTS } = require('./pw3.cjs');
(async () => {
  const { browser, page } = await open({ width: 1440, height: 900 });
  await search(page, 'QA LV Vendor Golf HRPHA');
  await openEditor(page, 'CEB-VND-2026-3865');
  await page.getByTestId('edit-business-address').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(500);
  console.log(await page.getByTestId('edit-business-address').inputValue(), await page.getByTestId('edit-location-source-pending').innerText().catch(() => null));
  await page.screenshot({ path: `${SHOTS}/ac38-editor-no-location.png` });
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
