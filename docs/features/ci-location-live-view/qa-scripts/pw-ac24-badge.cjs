// AC24: badge "Verified on site" and "View store photo" alignment in the row editor. Args: width height scheme
const { open, search, openEditor, rect, vendors, SHOTS } = require('./pw-common.cjs');
const width = Number(process.argv[2] || 1280), height = Number(process.argv[3] || 900), scheme = process.argv[4] || 'light';
(async () => {
  const { browser, page, errs } = await open({ width, height, scheme });
  const V = vendors();
  await search(page, 'QA LV Vendor');
  await openEditor(page, V.echo);
  const root = page.getByTestId('edit-location-source');
  await root.scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  const badge = await rect(page.getByTestId('edit-location-source-badge'));
  const btn = await rect(page.getByTestId('edit-location-source-photo'));
  const row = await rect(page.getByTestId('edit-location-source-row'));
  const text = await rect(page.getByTestId('edit-location-source-text'));
  const panel = await rect(page.getByTestId(`edit-panel-${V.echo}`));
  const overflow = await page.evaluate(() => ({ docScroll: document.documentElement.scrollWidth, docClient: document.documentElement.clientWidth }));
  const rowOverflow = await page.getByTestId('edit-location-source-row').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  console.log(JSON.stringify({ width, scheme, badge, btn, row, text, panelRight: panel.right, overflow, rowOverflow,
    centreDiff: Math.abs(badge.cy - btn.cy).toFixed(2), sameLine: Math.abs(badge.cy - btn.cy) <= 2,
    wrapped: btn.y >= badge.bottom - 1, btnLeftVsBadgeLeft: (btn.x - badge.x).toFixed(1),
    labels: [await page.getByTestId('edit-location-source-badge').innerText(), await page.getByTestId('edit-location-source-photo').innerText()] }));
  await root.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  let box = await root.boundingBox();
  // A sticky queue header can cover the top of the viewport: bring the badge to ~60% of the height.
  const occluded = async () => page.getByTestId('edit-location-source-badge').evaluate((el) => { const r = el.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !(el === top || el.contains(top)); });
  console.log('badge occluded before adjust:', await occluded());
  await page.mouse.move(width / 2, height * 0.75);
  await page.mouse.wheel(0, box.y - (height - 170));
  await page.waitForTimeout(700);
  box = await root.boundingBox();
  console.log('badge occluded after adjust:', await occluded());
  console.log('root box at shot', JSON.stringify(box));
  await page.screenshot({ path: `${SHOTS}/ac24-badge-${width}-${scheme}.png` });
  console.log('errors', JSON.stringify(errs.filter((e) => !/404/.test(e)).slice(0, 5)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
