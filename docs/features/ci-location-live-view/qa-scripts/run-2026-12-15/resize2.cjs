const { open, search, openEditor, allIds } = require('./pw3.cjs');
(async () => {
  const { browser, page, net } = await open({ width: 1440, height: 900 });
  const id = allIds.juliet;
  await search(page, 'QA LV Vendor Juliet');
  await openEditor(page, id);
  await page.getByTestId('edit-phone').fill('09175550000');
  await page.getByTestId(`edit-panel-${id}`).locator('[aria-label="View business location"]').click();
  await page.getByTestId('edit-location-dialog').waitFor();
  await page.waitForTimeout(2000);
  const i = net.listen.length;
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.waitForTimeout(2500);
  console.log('dialog present', await page.getByTestId('edit-location-dialog').count(), 'editor', await page.getByTestId(`edit-panel-${id}`).count(), 'phone kept', await page.getByTestId('edit-phone').inputValue().catch(() => 'n/a'), 'search', await page.getByTestId('queue-search').inputValue().catch(() => 'n/a'));
  console.log('listen after resize', JSON.stringify(net.listen.slice(i).map((l) => ({ remove: /removeTarget/.test(l.body), add: /addTarget/.test(l.body) })).filter((x) => x.add || x.remove)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
