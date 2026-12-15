// AC39-AC43 web check: row editor lock, live dialog, listener close, Store photo, print, save, nominatim.
const { open, search, openEditor, rect, allIds, SHOTS } = require('./pw3.cjs');
const { execSync } = require('child_process');
const ciSave = (id, lat, lng, hex, label) => execSync(`QA_SUFFIX=Kilo node seed-lv3.mjs move ${id} ${lat} ${lng} ${hex} "${label}"`, { cwd: __dirname }).toString().trim();
const log = (...a) => console.log(...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
async function mapInfo(page, tid) {
  return page.evaluate((tid) => {
    const pane = document.querySelector(`[data-testid="${tid}-map"]`);
    const c = pane && pane.querySelector('.leaflet-container');
    if (!c) return { leaflet: false };
    const cr = c.getBoundingClientRect();
    const m = c.querySelector('.leaflet-marker-icon');
    const mr = m && m.getBoundingClientRect();
    const tiles = [...c.querySelectorAll('img.leaflet-tile')];
    const loaded = tiles.filter((t) => t.classList.contains('leaflet-tile-loaded'));
    // tile coverage: union bbox of loaded tiles vs container
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    for (const t of loaded) { const r = t.getBoundingClientRect(); minX = Math.min(minX, r.left); minY = Math.min(minY, r.top); maxX = Math.max(maxX, r.right); maxY = Math.max(maxY, r.bottom); }
    return { leaflet: true, container: { x: cr.x, y: cr.y, w: cr.width, h: cr.height }, marker: mr ? { cx: mr.x + mr.width / 2, bottom: mr.bottom, title: m.getAttribute('title'), draggable: m.classList.contains('leaflet-marker-draggable') } : null,
      markerOffsetFromCentre: mr ? { dx: +(mr.x + mr.width / 2 - (cr.x + cr.width / 2)).toFixed(1), dy: +(mr.bottom - (cr.y + cr.height / 2)).toFixed(1) } : null,
      tiles: tiles.length, loaded: loaded.length, covers: loaded.length ? (minX <= cr.left + 1 && minY <= cr.top + 1 && maxX >= cr.right - 1 && maxY >= cr.bottom - 1) : false, cursor: getComputedStyle(c).cursor,
      tileHosts: [...new Set(tiles.map((t) => { try { return new URL(t.src).host; } catch { return '?'; } }))] };
  }, tid);
}
(async () => {
  const { browser, page, net, errs } = await open({ width: 1000, height: 900 });
  const id = allIds.echo;
  const dlg = 'edit-location-dialog';
  await search(page, 'QA LV Vendor Echo');
  await openEditor(page, id);
  const panel = page.getByTestId(`edit-panel-${id}`);
  const openDlg = async () => { await panel.locator('[aria-label="View business location"]').first().click(); await page.getByTestId(`${dlg}-panes`).waitFor({ timeout: 20000 }); await page.waitForTimeout(3000); };
  await openDlg();
  let m = await rect(page.getByTestId(`${dlg}-map`)), p = await rect(page.getByTestId(`${dlg}-photo-pane`));
  log('1000: map', m, 'photo', p, 'side', Math.abs(m.y - p.y) < 2);
  log('1000 map info', await mapInfo(page, dlg));
  await page.setViewportSize({ width: 860, height: 900 });
  await page.waitForTimeout(2500);
  m = await rect(page.getByTestId(`${dlg}-map`)); p = await rect(page.getByTestId(`${dlg}-photo-pane`));
  log('860 (resized while open): map', m, 'photo', p, 'stacked', p.y >= m.bottom - 1);
  log('860 map info (leaflet resize)', await mapInfo(page, dlg));
  await page.screenshot({ path: `${SHOTS}/ac39-dialog-resized-860.png` });
  await page.keyboard.press('Escape'); await page.waitForTimeout(1000);
  await page.setViewportSize({ width: 700, height: 900 });
  await page.waitForTimeout(2000);
  if (!(await panel.isVisible().catch(() => false))) await openEditor(page, id);
  await panel.locator('[aria-label="View business location"]').first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await openDlg();
  m = await rect(page.getByTestId(`${dlg}-map`)); p = await rect(page.getByTestId(`${dlg}-photo-pane`));
  log('700: map', m, 'photo', p, 'stacked', p.y >= m.bottom - 1);
  log('700 map info', await mapInfo(page, dlg));
  await page.screenshot({ path: `${SHOTS}/ac39-dialog-700-stacked.png` });
  await page.getByTestId(`${dlg}-photo-pane`).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/ac39-dialog-700-stacked-photo.png` });
  await page.keyboard.press('Escape'); await page.waitForTimeout(1000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(2000);
  if (!(await panel.isVisible().catch(() => false))) await openEditor(page, id);
  await openDlg();
  // AC41: close and check listen channel
  const listenIdx = net.listen.length;
  await page.keyboard.press('Escape');
  await page.waitForTimeout(3000);
  log('dialog closed', !(await page.getByTestId(`${dlg}-panes`).isVisible().catch(() => false)));
  const after = net.listen.slice(listenIdx);
  log('AC41 listen requests after close', after.map((l) => ({ m: l.method, remove: /removeTarget/.test(l.body), add: /addTarget/.test(l.body), body: l.body.slice(0, 160), type: (l.u.match(/TYPE=(\w+)/) || [])[1] })));
  const photoAfterClose = net.photo.length;
  log(ciSave(id, 10.2961784, 123.9038501, '8fb8de', 'QA STORE BACK'));
  await page.waitForTimeout(6000);
  log('AC41 after 2nd CI save: photo calls +', net.photo.length - photoAfterClose, 'dialog present', await page.getByTestId(`${dlg}-panes`).count(), 'listen reqs since close', net.listen.length - listenIdx);
  // badge + helper refreshed after close?
  const ptext2 = await panel.innerText();
  log('editor helper after close', (ptext2.match(/Pinned · [0-9., ]+/) || [])[0]);
  // AC42: Store photo in preview
  const sp = page.getByTestId('id-card-location');
  log('store photo btn', await sp.count(), await sp.getAttribute('aria-label').catch(() => null), 'disabled', await sp.getAttribute('aria-disabled').catch(() => null));
  const actR = await rect(page.getByTestId('id-card-print')); const spR = await rect(sp);
  log('print vs store photo rects', actR, spR);
  await sp.click();
  await page.getByTestId('preview-location-dialog-panes').waitFor({ timeout: 15000 });
  await page.waitForTimeout(3000);
  log('preview dialog details', await page.getByTestId('preview-location-dialog-details-coords').innerText(), await page.getByTestId('preview-location-dialog-details').innerText().then((t) => t.slice(0, 120)));
  log('preview dialog map', await mapInfo(page, 'preview-location-dialog'));
  await page.screenshot({ path: `${SHOTS}/ac42-store-photo-dialog.png` });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);
  await page.getByTestId('id-card-print').click();
  await page.waitForTimeout(3000);
  log('print calls', await page.evaluate(() => window.__printCalls));
  await page.screenshot({ path: `${SHOTS}/ac42-preview-actions.png` });
  // AC43: save another field
  const btype = page.getByTestId('edit-business-type');
  await btype.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await btype.fill('Dry goods and snacks');
  const upd2 = [];
  page.on('request', (r) => { if (r.url().includes('/updateVendor')) upd2.push(r.postData() || ''); });
  await page.getByTestId('edit-save').click();
  await page.waitForTimeout(5000);
  log('AC43 updateVendor body keys', upd2.map((b) => { try { return Object.keys(JSON.parse(b).data.patch); } catch { return b.slice(0, 200); } }));
  log('toast', await page.getByTestId('edit-toast').innerText().catch(() => null), 'notice', await page.getByTestId('page-notice').innerText().catch(() => null));
  log(execSync(`QA_SUFFIX=Kilo node seed-lv3.mjs get ${id}`, { cwd: __dirname }).toString().trim());
  // re-open editor to see badge
  if (!(await page.getByTestId(`edit-panel-${id}`).isVisible().catch(() => false))) await openEditor(page, id);
  log('badge after save', await page.getByTestId('edit-location-source-badge').innerText().catch(() => null));
  await page.getByTestId('edit-location-source').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/ac43-after-save-verified.png` });
  log('NOMINATIM requests total', net.nominatim.length, 'total requests', net.all.length);
  log('external hosts', [...new Set(net.all.map((u) => { try { return new URL(u).host; } catch { return '?'; } }))]);
  log('errors', errs.filter((e) => !/404/.test(e)).slice(0, 8));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
