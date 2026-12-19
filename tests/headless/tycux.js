/* Startup Tycoon: dead ends tell you what happened, and the next
   step actually does it. Layout is unchanged. */
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8099';
let pass = 0, fail = 0;
const ok = (condition, name) => {
  condition ? pass++ : fail++;
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}`);
};

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(String(error)));
    await page.addInitScript(() => localStorage.setItem('tycoon:welcomeSeen-v1', '1'));
    await page.goto(BASE + '/tycoon/play.html', { waitUntil: 'load' });
    await page.waitForFunction(() => document.getElementById('cash-val').textContent === '400', { timeout: 8000 });

    await page.click('#elevator-btn');
    await page.waitForSelector('.floor-card');
    const closed = await page.evaluate(() => {
      const cash = document.getElementById('cash-val').textContent;
      const card = [...document.querySelectorAll('.floor-card')].find(el => el.textContent.includes('Café'));
      card.click();
      const gym = [...document.querySelectorAll('.floor-card')].find(el => el.textContent.includes('Gym'));
      gym.click();
      return {
        cash,
        after: document.getElementById('cash-val').textContent,
        cafe: document.getElementById('elev-msg').textContent,
        cafeSub: card.querySelector('.sub').textContent,
      };
    });
    ok(closed.cash === closed.after, 'closed floors do not spend cash (' + closed.cash + ')');
    ok(/isn't open/.test(closed.cafe) && !/placeholder/i.test(closed.cafe),
      'a closed floor says so: ' + closed.cafe);
    ok(closed.cafeSub === 'Not open yet', 'café card says Not open yet');
    await page.click('#elev-close');

    const premium = page.locator('#upgrades .upg-btn', { hasText: 'Premium Tier' });
    await premium.click();
    await premium.click();
    const ideation = page.locator('#upgrades .upg-btn', { hasText: 'Faster Ideation' });
    await ideation.click();
    await ideation.click();
    await ideation.click();
    await page.waitForFunction(() => /CEO desk/.test(document.getElementById('na-title').textContent), { timeout: 4000 });
    const cashLeft = await page.locator('#cash-val').textContent();
    ok(Number(cashLeft) < 75, 'founder is short of the first engineer ($' + cashLeft + ')');
    await page.click('#next-action-card');
    const walked = await page.evaluate(() =>
      [...document.querySelectorAll('.toast')].map(el => el.textContent).join(' | '));
    ok(/Walking to the CEO desk/.test(walked), 'the desk step says it is walking you there');

    await context.close();

    const hiredCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const hiredPage = await hiredCtx.newPage();
    hiredPage.on('pageerror', error => errors.push(String(error)));
    await hiredPage.addInitScript(() => localStorage.setItem('tycoon:welcomeSeen-v1', '1'));
    await hiredPage.goto(BASE + '/tycoon/play.html', { waitUntil: 'load' });
    await hiredPage.waitForFunction(() => /first engineer/.test(document.getElementById('na-title').textContent), { timeout: 8000 });
    await hiredPage.click('#next-action-card');
    await hiredPage.waitForFunction(() => /Hired engineer|Adopted beagle/.test(document.getElementById('feed-list').textContent), { timeout: 4000 });
    const afterHire = await hiredPage.evaluate(() => ({
      title: document.getElementById('na-title').textContent,
      feed: document.getElementById('feed-list').textContent,
      toast: [...document.querySelectorAll('.toast')].map(el => el.textContent).join(' | '),
    }));
    ok(!/first engineer/.test(afterHire.title), 'next step hires the engineer and moves on: ' + afterHire.title);
    ok(/Hired engineer|Adopted beagle/.test(afterHire.feed + afterHire.toast), 'hire shows a visible confirmation');

    await hiredPage.keyboard.down('w');
    await hiredPage.evaluate(() => window.dispatchEvent(new Event('blur')));
    await hiredPage.keyboard.up('w');
    await hiredPage.waitForTimeout(200);

    ok(errors.length === 0, 'zero page errors' + (errors.length ? ' — ' + errors.join('; ') : ''));
    await hiredCtx.close();
  } catch (err) {
    ok(false, 'suite crashed: ' + err);
  }
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
