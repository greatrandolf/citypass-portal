const { chromium } = require('/Users/fullscale/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const fs = require('fs');
const S = '/private/tmp/claude-502/s/300695753205/scratchpad';
const SH = '/Users/fullscale/Desktop/cp-agents/citypass-portal/docs/features/ci-location-role/screenshots';
(async () => {
  const creds = JSON.parse(fs.readFileSync(`${S}/qa-creds.json`, 'utf8'));
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await page.goto('http://localhost:8097', { waitUntil: 'networkidle', timeout: 300000 });
  await page.waitForTimeout(1500);
  if (await page.getByTestId('login-email').isVisible().catch(() => false)) {
    await page.getByTestId('login-email').fill(creds.email); await page.getByTestId('login-password').fill(creds.password); await page.getByTestId('login-submit').click(); await page.waitForTimeout(4000);
  }
  await page.goto('http://localhost:8097/accounts', { waitUntil: 'load' });
  await page.getByTestId('new-account').waitFor({ timeout: 60000 }); await page.waitForTimeout(2000);
  const uids = { 'qa-ci@example.test': '5qghZpqV2sfJEOvdV5PSQXualYpy', 'qa-officer@example.test': 'OQrTd0s4sfqPDvxG9PUJG6Oq99Dv', 'qa-ci-sweeper@example.test': 'l8tec1FahnpLYIdISqBDNW2tHkck' };
  for (const [e, uid] of Object.entries(uids)) {
    const row = page.getByTestId(`account-row-${uid}`);
    if (!(await row.count())) { console.log(e, 'row not found'); continue; }
    await row.scrollIntoViewIfNeeded();
    const t = await row.innerText();
    console.log(e, '|', t.replace(/\n+/g, ' | ').slice(0, 160), '| CI badge:', t.includes('Credit Investigation Location'), '| no-portal-role el:', await page.getByTestId(`account-no-portal-role-${uid}`).count());
    if (e === 'qa-ci@example.test') { await row.evaluate((el) => el.scrollIntoView({ block: 'center' })); await page.waitForTimeout(400); await page.screenshot({ path: `${SH}/ac18-account-row-ci.png` }); }
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
