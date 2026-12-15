// ci-pending-status AC32 (web): queue marker, preview chip, Pending CI filter, pass view. Args: width height scheme
const { open, search, rect, allIds, BASE } = require('./pw3.cjs');
const PS = '/Users/fullscale/Desktop/cp-agents/citypass-portal/docs/features/ci-pending-status/screenshots';
const log = (...a) => console.log(...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
const width = Number(process.argv[2] || 1440), height = Number(process.argv[3] || 900), scheme = process.argv[4] || 'light';
(async () => {
  const { browser, page, errs } = await open({ width, height, scheme });
  const tag = `${width}-${scheme}`;
  await search(page, 'QA LV Vendor');
  const rows = await page.$$eval('[data-testid^="edit-toggle-"]', (els) => els.map((e) => e.getAttribute('data-testid').replace('edit-toggle-', '')));
  const markers = {};
  for (const id of rows) markers[id] = await page.getByTestId(`pending-ci-label-${id}`).count();
  log('rows/markers (1 = Pending CI shown)', markers);
  log('echo (verified)', markers[allIds.echo], 'hotel (verified by B9)', markers[allIds.hotel], 'foxtrot (unverified)', markers[allIds.foxtrot]);
  await page.screenshot({ path: `${PS}/ac32-queue-${tag}.png` });
  // preview each: click the row name (selects preview)
  for (const [k, id] of [['foxtrot', allIds.foxtrot], ['echo', allIds.echo]]) {
    await search(page, k === 'echo' ? 'QA LV Vendor Echo' : 'QA LV Vendor Foxtrot');
    const row = page.getByTestId(`queue-row-${id}`);
    await row.locator('text=QA LV Vendor').first().click();
    await page.waitForTimeout(1500);
    const cs = await page.getByTestId('card-status').innerText().catch(() => null);
    const cid = await page.getByTestId('id-card-front').innerText().then((t) => (t.match(/CEB-VND-\d+-\d+/) || [])[0]).catch(() => null);
    log(`preview ${k}`, cs, 'card shows', cid);
    if (width >= 1024) await page.screenshot({ path: `${PS}/ac32-preview-${k}-${tag}.png` });
    else { await page.getByTestId('card-status').evaluate((el) => el.scrollIntoView({ block: 'center' })); await page.waitForTimeout(400); await page.screenshot({ path: `${PS}/ac32-preview-${k}-${tag}.png` }); }
  }
  // filter
  await search(page, 'QA LV Vendor');
  await page.getByTestId('vendor-status-filter').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  log('filter hint', await page.getByTestId('vendor-status-filter').getAttribute('aria-describedby').catch(() => null), await page.getByTestId('vendor-status-filter').evaluate((el) => el.getAttribute('aria-label') + ' | ' + (el.title || '')));
  await page.getByTestId('vendor-status-filter').click();
  await page.waitForTimeout(600);
  const opts = await page.$$eval('[data-testid^="vendor-status-filter-option-"]', (els) => els.map((e) => e.innerText.trim()));
  log('menu options', opts);
  await page.screenshot({ path: `${PS}/ac32-filter-menu-${tag}.png` });
  await page.getByTestId('vendor-status-filter-option-pending-ci').click();
  await page.waitForTimeout(1500);
  const frows = await page.$$eval('[data-testid^="edit-toggle-"]', (els) => els.map((e) => e.getAttribute('data-testid').replace('edit-toggle-', '')));
  const fm = {}; for (const id of frows) fm[id] = await page.getByTestId(`pending-ci-label-${id}`).count();
  log('pending filter rows', fm, 'contains echo?', frows.includes(allIds.echo), 'hotel?', frows.includes(allIds.hotel), 'foxtrot?', frows.includes(allIds.foxtrot));
  log('header text', (await page.getByTestId('queue-sticky-header').innerText()).replace(/\n/g, ' | ').slice(0, 200));
  await page.screenshot({ path: `${PS}/ac32-filter-pending-${tag}.png` });
  // pass view
  for (const [k, id] of [['foxtrot', allIds.foxtrot], ['echo', allIds.echo]]) {
    await page.goto(`${BASE}/vendors/${id}`, { waitUntil: 'load' });
    await page.getByTestId('pass-status').waitFor({ timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(1500);
    log(`pass view ${k}`, await page.getByTestId('pass-status').innerText().catch(() => null));
    await page.getByTestId('pass-status').evaluate((el) => el.scrollIntoView({ block: 'center' })).catch(() => {});
    await page.screenshot({ path: `${PS}/ac32-pass-${k}-${tag}.png` });
  }
  log('overflow', await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]));
  log('errors', errs.filter((e) => !/404/.test(e)).slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
