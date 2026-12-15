const { open, search, SHOTS } = require('./pw-common.cjs');
(async () => {
  const { browser, page, errs } = await open({ width: 1440, height: 900 });
  await page.screenshot({ path: `${SHOTS}/explore-vendors.png` });
  const ids = await page.$$eval('[data-testid]', (els) => els.map((e) => e.getAttribute('data-testid')).filter((t) => /add|issue|toggle/i.test(t)).slice(0, 40));
  console.log(ids.join(' '));
  console.log('errors', JSON.stringify(errs.slice(0, 5)));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
