// Inspector app web: sign in (local emulator QA account) and open the CI Location tab.
const { chromium } = require('/Users/fullscale/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const fs = require('fs');
const creds = JSON.parse(fs.readFileSync('/private/tmp/claude-502/s/300695753205/scratchpad/qa-creds.json', 'utf8'));
const OUT = process.argv[2];
const BASE = 'http://localhost:8096';
const scheme = process.argv[3] || 'light';
const width = Number(process.argv[4] || 1280), height = Number(process.argv[5] || 800);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  const camCalls = [];
  await page.exposeFunction('__qaCam', (w) => camCalls.push(w));
  await page.addInitScript(() => {
    const md = navigator.mediaDevices;
    if (md && md.getUserMedia) { const o = md.getUserMedia.bind(md); md.getUserMedia = (c) => { window.__qaCam('getUserMedia'); return o(c); }; }
    if (navigator.geolocation) {
      const g = navigator.geolocation;
      const w = g.watchPosition.bind(g), c = g.getCurrentPosition.bind(g);
      g.watchPosition = (...a) => { window.__qaCam('watchPosition'); return w(...a); };
      g.getCurrentPosition = (...a) => { window.__qaCam('getCurrentPosition'); return c(...a); };
    }
  });
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 180000 });
  await page.waitForTimeout(1500);
  const useEmail = page.getByTestId('use-email');
  if (await useEmail.isVisible().catch(() => false)) await useEmail.click();
  if (await page.getByTestId('login-email').isVisible().catch(() => false)) {
    await page.getByTestId('login-email').fill(creds.email);
    await page.getByTestId('login-password').fill(creds.password);
    await page.getByTestId('login-submit').click();
    await page.waitForTimeout(4000);
  }
  await page.screenshot({ path: `${OUT}-after-login.png` });
  // Find the CI Location tab.
  const tab = page.getByTestId('tab-ci-location');
  if (!(await tab.isVisible().catch(() => false))) {
    console.log('tab not visible; url', page.url());
    console.log((await page.innerText('body')).slice(0, 1500));
  }
  const tabs = await page.locator('[role="tab"], [data-testid^="tab-"]').allInnerTexts().catch(() => []);
  console.log('tabs:', JSON.stringify(tabs));
  await tab.click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}-ci-tab.png` });
  console.log('url', page.url(), 'title', await page.title());
  console.log('web card text:', await page.getByTestId('ci-location-web').innerText().catch((e) => 'ERR ' + e.message));
  console.log('video elements:', await page.locator('video').count());
  console.log('camera/geo calls:', JSON.stringify(camCalls));
  // Deep link reload
  await page.goto(page.url(), { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  console.log('after reload has message:', await page.getByText('CI Location is available in the Android app.').isVisible().catch(() => false));
  await page.screenshot({ path: `${OUT}-ci-tab-reload.png` });
  // Back to Scanner tab and Results
  await page.getByTestId('tab-ci-location').isVisible();
  console.log('console:', JSON.stringify(logs.slice(0, 15), null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
