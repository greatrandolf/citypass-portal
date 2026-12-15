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
  const { browser, page, net, errs } = await open({ width: 1440, height: 900 });
  const id = allIds.echo;
  await search(page, 'QA LV Vendor Echo');
  await openEditor(page, id);
  // AC39a: address locked
  const addr = page.getByTestId('edit-business-address');
  await addr.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(500);
  const before = await addr.inputValue();
  await addr.click({ force: true }).catch(() => {});
  await page.keyboard.type('XYZ');
  log('AC39 address readOnly', await addr.evaluate((el) => el.readOnly), 'value before', before, 'after typing', await addr.inputValue());
  const panel = page.getByTestId(`edit-panel-${id}`);
  const ptext = await panel.innerText();
  log('AC39 helper', (ptext.match(/Pinned · [0-9., ]+|No location yet[^\n]*/) || [])[0]);
  log('pick/move/remove texts in panel', /Pick location|Use this location|Remove pin|Move pin/i.test(ptext));
  await page.screenshot({ path: `${SHOTS}/ac39-editor-address-locked.png` });
  // Open dialog via pin icon
  const pin = panel.locator('[aria-label="View business location"]');
  log('pin action count', await pin.count());
  const listenBeforeOpen = net.listen.length;
  await pin.first().click();
  const dlg = 'edit-location-dialog';
  await page.getByTestId(`${dlg}-panes`).waitFor({ timeout: 20000 });
  await page.waitForTimeout(4000);
  const panes = await rect(page.getByTestId(`${dlg}-panes`));
  const mapR = await rect(page.getByTestId(`${dlg}-map`));
  const photoR = await rect(page.getByTestId(`${dlg}-photo-pane`));
  const dialogBox = await page.evaluate((dlg) => {
    // widest ancestor of the panes that is narrower than the viewport = dialog card
    let n = document.querySelector(`[data-testid="${dlg}-panes"]`); let best = null;
    while (n && n !== document.body) { const r = n.getBoundingClientRect(); if (r.width < window.innerWidth - 2) best = { w: r.width, h: r.height, x: r.x }; n = n.parentElement; }
    return best;
  }, dlg);
  log('AC39 dialog card', dialogBox, 'panes', panes, 'map', mapR, 'photo', photoR, 'sideBySide', Math.abs(mapR.y - photoR.y) < 2 && photoR.x > mapR.right - 1);
  log('AC39 map info 1440', await mapInfo(page, dlg));
  const photoImg = async () => page.evaluate((dlg) => { const p = document.querySelector(`[data-testid="${dlg}-photo-pane"]`); const img = p && p.querySelector('img'); const r = img && img.getBoundingClientRect(); return img ? { src: img.src.slice(0, 60), w: r.width, h: r.height, nat: img.naturalWidth } : (p ? p.innerText.slice(0, 80) : null); }, dlg);
  log('photo', await photoImg());
  const details = async () => ({ coords: await page.getByTestId(`${dlg}-details-coords`).innerText().catch(() => null), verif: await page.getByTestId(`${dlg}-details-verification`).innerText().catch(() => null), status: await page.getByTestId(`${dlg}-details-status`).innerText().catch(() => null), address: await page.getByTestId(`${dlg}-details-address`).innerText().catch(() => null), maps: await page.getByTestId(`${dlg}-details-maps`).getAttribute('href').catch(() => null) });
  log('details before', await details());
  await page.screenshot({ path: `${SHOTS}/ac39-dialog-1440.png` });
  // AC40: live update
  const photoCallsBefore = net.photo.length;
  const t0 = Date.now();
  log(ciSave(id, 10.2988784, 123.9038501, 'e8b04a', 'QA STORE MOVED'));
  let upd = null;
  for (let i = 0; i < 40; i++) { const d = await details(); if (d.coords && d.coords.includes('10.298878')) { upd = (Date.now() - t0) / 1000; break; } await page.waitForTimeout(250); }
  await page.waitForTimeout(3000);
  log('AC40 coords updated after s', upd, 'details after', await details(), 'photo calls +', net.photo.length - photoCallsBefore, 'announcer', await page.getByTestId(`${dlg}-announcer`).innerText().catch(() => null));
  log('photo after', await photoImg());
  log('map after move', await mapInfo(page, dlg));
  await page.screenshot({ path: `${SHOTS}/ac40-dialog-live-updated.png` });
  // AC39c: narrow 700 while open -> stacked, leaflet resized
  await page.setViewportSize({ width: 700, height: 900 });
  await page.waitForTimeout(2000);
  const m2 = await rect(page.getByTestId(`${dlg}-map`)); const p2 = await rect(page.getByTestId(`${dlg}-photo-pane`));
  log('AC39 700 map', m2, 'photo', p2, 'stacked', p2.y >= m2.bottom - 1);
  log('AC39 700 map info', await mapInfo(page, dlg));
  await page.screenshot({ path: `${SHOTS}/ac39-dialog-700-stacked.png` });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(2000);
  log('back to 1440 map info', await mapInfo(page, dlg));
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
