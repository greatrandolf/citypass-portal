// ci-location-role AC36-AC38 (+AC32 sweeper drawer observed): inspector app WEB build against local emulators.
const { chromium } = require('/Users/fullscale/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const fs = require('fs');
const creds = JSON.parse(fs.readFileSync('/private/tmp/claude-502/s/300695753205/scratchpad/qa3/citypass-qa-roles-creds.json', 'utf8'));
const SH = '/Users/fullscale/Desktop/cp-agents/citypass-portal/docs/features/ci-location-role/screenshots';
const BASE = 'http://localhost:8098';
const log = (...a) => console.log(...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
const tabs = (page) => page.$$eval('[data-testid^="tab-"]', (els) => els.filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.getAttribute('data-testid')));
(async () => {
  const browser = await chromium.launch();
  const only = process.argv[2];
  for (const [email, tag] of [['qa-ci@example.test', 'ci'], ['qa-officer@example.test', 'officer'], ['qa-insp@example.test', 'insp'], ['qa-both@example.test', 'both'], ['qa-super@example.test', 'super'], ['qa-ci-sweeper@example.test', 'ci-sweeper']]) {
    if (only && only !== tag) continue;
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    const hosts = new Set(); page.on('request', (r) => { try { hosts.add(new URL(r.url()).host); } catch {} });
    const calls = []; page.on('request', (r) => { if (r.url().includes(':5001')) calls.push(r.url().split('/').pop()); });
    await page.goto(BASE, { waitUntil: 'networkidle', timeout: 300000 });
    await page.getByTestId('login-email').waitFor({ timeout: 120000 });
    await page.getByTestId('login-email').fill(email);
    await page.getByTestId('login-password').fill(creds[email]);
    await page.getByTestId('login-submit').click();
    await page.waitForTimeout(6000);
    const url1 = page.url().replace(BASE, '');
    const r = { url: url1, tabs: await tabs(page), loginError: await page.getByTestId('login-error').innerText().catch(() => null), ciScreen: await page.getByTestId('ci-location-screen').count(), viewfinder: await page.locator('[data-testid*="viewfinder"]').count() };
    const bodyText = (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 300);
    log(tag, r, 'text:', bodyText);
    await page.screenshot({ path: `${SH}/app-web-${tag}-after-login.png` });
    if (tag === 'ci') {
      for (const path of ['/results', '/', '/result/scan-1', '/vendor/scan-1']) {
        await page.goto(BASE + path, { waitUntil: 'load' });
        await page.waitForTimeout(5000);
        log('ci deep link', path, '->', page.url().replace(BASE, ''), 'tabs', await tabs(page), 'ci-screen', await page.getByTestId('ci-location-screen').count(), 'viewfinder', await page.locator('[data-testid*="viewfinder"]').count());
        if (path === '/results') await page.screenshot({ path: `${SH}/app-web-ci-typed-results.png` });
      }
      await page.getByTestId('tab-account').click().catch(() => {});
      await page.waitForTimeout(2000);
      log('ci account tab text', (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 300));
      await page.screenshot({ path: `${SH}/app-web-ci-account.png` });
    }
    if (tag === 'insp') {
      await page.goto(BASE + '/ci-location', { waitUntil: 'load' }); await page.waitForTimeout(5000);
      log('insp deep link /ci-location ->', page.url().replace(BASE, ''), 'ci-screen', await page.getByTestId('ci-location-screen').count());
    }
    if (tag === 'officer') {
      await page.goto(BASE + '/', { waitUntil: 'load' }); await page.waitForTimeout(5000);
      log('officer after reload ->', page.url().replace(BASE, ''), 'login-error', await page.getByTestId('login-error').innerText().catch(() => null), 'home shown', await page.locator('text=/home/i').count());
    }
    log(tag, 'callables', calls, 'hosts', [...hosts], 'errors', errs.slice(0, 3));
    await ctx.close();
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
