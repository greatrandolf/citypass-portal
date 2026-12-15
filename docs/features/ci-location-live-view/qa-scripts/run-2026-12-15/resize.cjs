const { open, search, openEditor, rect, allIds, SHOTS } = require('./pw3.cjs');
(async () => {
  const { browser, page } = await open({ width: 1440, height: 900 });
  const id = allIds.echo;
  await search(page, 'QA LV Vendor Echo');
  await openEditor(page, id);
  await page.getByTestId(`edit-panel-${id}`).locator('[aria-label="View business location"]').click();
  await page.getByTestId('edit-location-dialog-panes').waitFor();
  for (const w of [1200, 1000, 899, 800, 700]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.waitForTimeout(1500);
    const tids = await page.$$eval('[data-testid*="location-dialog"]', (els) => [...new Set(els.map((e) => e.getAttribute('data-testid')))].slice(0, 6));
    console.log(w, 'dialog tids', JSON.stringify(tids), 'editor open', await page.getByTestId(`edit-panel-${id}`).count());
    await page.screenshot({ path: `/private/tmp/claude-502/s/300695753205/scratchpad/qa3/resize-${w}.png` });
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
