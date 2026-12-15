// ci-location-role AC35 (+AC16/AC18/AC19 observed on web): portal role picker and activation QR rules.
const { chromium } = require('/Users/fullscale/.npm/_npx/e41f203b7505f1fb/node_modules/playwright');
const fs = require('fs');
const S = '/private/tmp/claude-502/s/300695753205/scratchpad';
const SH = '/Users/fullscale/Desktop/cp-agents/citypass-portal/docs/features/ci-location-role/screenshots';
const BASE = 'http://localhost:8097';
const log = (...a) => console.log(...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
const rnd = () => Array.from({ length: 5 }, () => 'abcdefghjkmnpqrstuvwxyz'[Math.floor(Math.random() * 23)]).join('');
(async () => {
  const creds = JSON.parse(fs.readFileSync(`${S}/qa-creds.json`, 'utf8'));
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const hosts = new Set(); page.on('request', (r) => { try { hosts.add(new URL(r.url()).host); } catch {} });
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 300000 });
  await page.waitForTimeout(1500);
  if (await page.getByTestId('login-email').isVisible().catch(() => false)) {
    await page.getByTestId('login-email').fill(creds.email);
    await page.getByTestId('login-password').fill(creds.password);
    await page.getByTestId('login-submit').click();
    await page.waitForTimeout(4000);
  }
  await page.goto(`${BASE}/accounts`, { waitUntil: 'load' });
  await page.getByTestId('new-account').waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500);
  async function create(label, roleIds, shotName) {
    await page.getByTestId('new-account').click();
    await page.getByTestId('account-dialog').waitFor();
    await page.waitForTimeout(800);
    if (shotName === 'ci') {
      const order = await page.$$eval('[data-testid^="role-"]', (els) => els.map((e) => e.getAttribute('data-testid')).filter((t) => /^role-(vendor-management|inspector|ci-location|officer|street-sweeper|ccto|group-\w+|super-admin|admin)$/.test(t)));
      log('checklist order', [...new Set(order)]);
      const labels = await page.getByTestId('role-ci-location').evaluate((el) => el.innerText || el.getAttribute('aria-label'));
      log('ci row label', labels, 'disabled', await page.getByTestId('role-ci-location').getAttribute('aria-disabled'));
      const ys = {}; for (const t of ['role-vendor-management', 'role-inspector', 'role-ci-location', 'role-officer']) { const b = await page.getByTestId(t).boundingBox(); ys[t] = b && [Math.round(b.x), Math.round(b.y)]; }
      log('positions', ys);
      await page.screenshot({ path: `${SH}/ac35-role-picker.png` });
      // super admin lock behaviour (AC16, observed)
      await page.getByTestId('role-super-admin').click(); await page.waitForTimeout(400);
      log('with super admin: ci checked/disabled', await page.getByTestId('role-ci-location').getAttribute('aria-checked'), await page.getByTestId('role-ci-location').getAttribute('aria-disabled'));
      await page.screenshot({ path: `${SH}/ac35-role-picker-super-locked.png` });
      await page.getByTestId('role-super-admin').click(); await page.waitForTimeout(400);
      log('after unticking super admin: ci checked', await page.getByTestId('role-ci-location').getAttribute('aria-checked'));
    }
    const email = `qa-${shotName}-web-${rnd()}@example.test`;
    await page.getByTestId('account-name').fill(`QA ${label} Web`);
    await page.getByTestId('account-email').fill(email);
    for (const r of roleIds) await page.getByTestId(r).click();
    await page.waitForTimeout(300);
    log(label, 'checked', await Promise.all(roleIds.map((r) => page.getByTestId(r).getAttribute('aria-checked'))));
    await page.getByTestId('account-save').click();
    await page.getByTestId('activation-panel').waitFor({ timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const res = {
      qr: await page.getByTestId('activation-qr').count(), link: await page.getByTestId('activation-link').count(),
      intro: await page.getByTestId('activation-intro').innerText().catch(() => null),
      noAppQr: await page.getByTestId('activation-no-app-qr').innerText().catch(() => null),
      formError: await page.getByTestId('account-form-error').innerText().catch(() => null),
    };
    log(label, email, res);
    await page.screenshot({ path: `${SH}/ac35-activation-${shotName}.png` });
    await page.getByTestId('activation-done').first().click().catch(() => page.keyboard.press('Escape'));
    await page.waitForTimeout(1500);
    return email;
  }
  const ciEmail = await create('CI', ['role-ci-location'], 'ci');
  const offEmail = await create('Officer', ['role-officer'], 'officer');
  const bothEmail = await create('CI+Officer', ['role-ci-location', 'role-officer'], 'ci-officer');
  // AC18: row badge
  for (const e of [ciEmail]) {
    const row = page.locator(`text=${e}`).first();
    await row.scrollIntoViewIfNeeded().catch(() => {});
    const rowText = await row.evaluate((el) => { let n = el; for (let i = 0; i < 6 && n.parentElement; i++) n = n.parentElement; return n.innerText; }).catch(() => '');
    log('row text for', e, rowText.replace(/\n/g, ' | ').slice(0, 250), 'has CI badge', rowText.includes('Credit Investigation Location'), 'no portal role text', rowText.includes('No portal role'));
    await page.screenshot({ path: `${SH}/ac35-account-row-ci.png` });
  }
  log('hosts', [...hosts]); log('errors', errs.slice(0, 5));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
