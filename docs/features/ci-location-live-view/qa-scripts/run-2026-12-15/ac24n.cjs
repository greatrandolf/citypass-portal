const { open, search, openEditor, rect, allIds, SHOTS } = require('./pw3.cjs');
(async () => {
  const w = Number(process.argv[2] || 360), scheme = process.argv[3] || 'light';
  const { browser, page } = await open({ width: w, height: Number(process.argv[4] || 780), scheme });
  await search(page, 'QA LV Vendor Echo');
  await openEditor(page, allIds.echo);
  const b = page.getByTestId('edit-location-source-badge');
  await page.getByTestId('edit-location-source-text').evaluate((el) => el.scrollIntoView({ block: 'end' }));
  await page.waitForTimeout(700);
  const top = await b.evaluate((el) => { const r = el.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return el === t || el.contains(t); });
  console.log('badge visible on top:', top, JSON.stringify(await rect(b)), JSON.stringify(await rect(page.getByTestId('edit-location-source-photo'))));
  console.log('docScroll', await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]));
  await page.screenshot({ path: `${SHOTS}/ac24-badge-${w}-${scheme}.png` });
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
