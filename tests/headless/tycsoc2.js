/* SOC 2 badges on the live office.
 *
 *  A. Type I shows its price, the MFA joke, and a locked Type II.
 *  B. Starting the audit spends cash and the progress bar survives reload.
 *  C. Finishing the audit pops the badge, the toast, and the deal multiplier.
 *  D. A phone can reach the audit button. Beagle Sim does not grow a panel.
 *  Z. Zero page errors.
 */
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:8099';
let pass = 0, fail = 0;
const ok = (c, n) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };

function seed() {
  localStorage.setItem('tycoon:welcomeSeen-v1', '1');
  localStorage.setItem('tycoon:tipsEnabled', '0');
  if (localStorage.getItem('soc2-test-finish') === '1') {
    try {
      const saved = JSON.parse(localStorage.getItem('startup-tycoon-v7') || '{}');
      saved.soc2 = saved.soc2 || { v: 1, earned: { type1: false, type2: false }, active: null };
      saved.soc2.active = { id: 'type1', elapsed: 59.9, quip: 'screenshot of MFA enabled' };
      saved.soc2.earned = { type1: false, type2: false };
      saved.savedAt = Date.now();
      saved.offlineRatePerSec = 0;
      localStorage.setItem('startup-tycoon-v7', JSON.stringify(saved));
    } catch (e) {}
    localStorage.removeItem('soc2-test-finish');
    return;
  }
  if (localStorage.getItem('startup-tycoon-v7')) return;
  localStorage.setItem('startup-tycoon-v7', JSON.stringify({
    v: 7,
    cash: 20000,
    allTimeCash: 5000,
    lifetimeCash: 5000,
    savedAt: Date.now(),
    offlineRatePerSec: 0,
    ideaWorkers: 3,
    ownedRooms: ['starter'],
  }));
}

(async () => {
  const launch = {
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  };
  if (process.env.CHROME_PATH) launch.executablePath = process.env.CHROME_PATH;
  const browser = await chromium.launch(launch);
  const errs = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 240)));
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (/vibrate|Intervention/.test(text)) return;
      errs.push(text.slice(0, 240));
    });
    await page.addInitScript(seed);
    await page.goto(BASE + '/tycoon/play.html', { waitUntil: 'load', timeout: 30000 });
    await page.waitForSelector('#soc2-panel', { timeout: 15000 });
    await page.waitForFunction(() => {
      const n = parseInt(document.getElementById('cash-val').textContent, 10);
      return n > 15000;
    }, { timeout: 10000 });

    const intro = await page.evaluate(() => {
      const panel = document.getElementById('soc2-panel');
      const btn = document.getElementById('soc2-type1-btn');
      const r = panel.getBoundingClientRect();
      return {
        quip: document.getElementById('soc2-quip').textContent,
        type2: document.getElementById('soc2-type2-btn').textContent,
        start: btn.textContent,
        disabled: btn.disabled,
        medals: !!document.getElementById('soc2-medals'),
        medalBox: document.getElementById('soc2-medal-type1').getBoundingClientRect().width,
        onScreen: r.height > 40 && r.top < 760 && r.bottom > 40 && r.left >= -2 && r.left < 400,
        scroll: document.documentElement.scrollWidth - innerWidth,
      };
    });
    ok(intro.quip === 'screenshot of MFA enabled', 'the MFA joke is on the card');
    ok(/Earn Type I first/.test(intro.type2), 'type II is locked (' + intro.type2 + ')');
    ok(/\$2,500/.test(intro.start) && intro.disabled === false, 'type I can start (' + intro.start + ')');
    ok(intro.medals && intro.medalBox > 8, 'header badges are on the laptop bar');
    ok(intro.onScreen, 'the audit card is on the laptop screen');
    ok(intro.scroll <= 1, 'the office does not scroll sideways (' + intro.scroll + ')');

    const before = await page.evaluate(() => parseInt(document.getElementById('cash-val').textContent, 10));
    await page.click('#soc2-type1-btn');
    await page.waitForFunction(() => {
      const bar = document.getElementById('soc2-bar-type1');
      return bar && !bar.hidden;
    });
    const spent = await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('startup-tycoon-v7'));
      return {
        cash: saved.cash,
        active: saved.soc2 && saved.soc2.active && saved.soc2.active.id,
        line: document.getElementById('soc2-line-type1').textContent,
      };
    });
    ok(spent.active === 'type1', 'the audit is in the save');
    ok(before - spent.cash >= 2500 && before - spent.cash < 4000, 'type I costs about $2,500 (' + before + ' → ' + spent.cash + ')');
    ok(/left/.test(spent.line), 'the progress line is counting (' + spent.line + ')');

    if (process.env.SOC2_SHOT) {
      await page.screenshot({ path: process.env.SOC2_SHOT, type: 'png' });
    }

    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#soc2-bar-type1:not([hidden])', { timeout: 15000 });
    const kept = await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('startup-tycoon-v7'));
      return saved.soc2 && saved.soc2.active && saved.soc2.active.id;
    });
    ok(kept === 'type1', 'reload keeps the open audit');

    await page.evaluate(() => localStorage.setItem('soc2-test-finish', '1'));
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#soc2-medal-type1.on', { timeout: 8000 });
    await page.waitForSelector('#soc2-earn.on', { timeout: 4000 });
    const earned = await page.evaluate(() => ({
      mult: document.getElementById('soc2-mult').textContent,
      toast: document.querySelector('#toast-container').textContent,
      title: document.getElementById('soc2-earn-title').textContent,
    }));
    ok(/1\.40/.test(earned.mult), 'type I multiplies deals (' + earned.mult + ')');
    ok(/Type I/.test(earned.toast) && /screenshot of MFA enabled|MFA|secret|policy|slack|sticky/i.test(earned.toast),
      'the earn toast landed (' + earned.toast.slice(0, 120) + ')');
    ok(/Type I/.test(earned.title), 'the earn card names the badge');

    if (process.env.SOC2_EARN_SHOT) {
      await page.screenshot({ path: process.env.SOC2_EARN_SHOT, type: 'png' });
    }

    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#soc2-medal-type1.on', { timeout: 15000 });
    const still = await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('startup-tycoon-v7'));
      return {
        mult: document.getElementById('soc2-mult').textContent,
        earned: !!(saved.soc2 && saved.soc2.earned && saved.soc2.earned.type1),
        cash: saved.cash,
        workers: saved.ideaWorkers,
      };
    });
    ok(still.earned && /1\.40/.test(still.mult), 'the badge is still in the save after reload');
    ok(still.workers === 3 && still.cash > 0, 'the rest of the save is still there');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#sidebar-toggle');
    await page.waitForFunction(() => document.getElementById('left-panel').classList.contains('open'));
    const phone = await page.evaluate(() => {
      const btn = document.getElementById('soc2-type2-btn');
      const r = btn.getBoundingClientRect();
      const medals = getComputedStyle(document.getElementById('soc2-medals')).display;
      return {
        h: r.height,
        w: r.width,
        medals,
        scroll: document.documentElement.scrollWidth - innerWidth,
      };
    });
    ok(phone.h >= 44 && phone.w >= 44, 'the phone audit button is tappable (' + Math.round(phone.w) + '×' + Math.round(phone.h) + ')');
    ok(phone.medals === 'none', 'header badges step aside on a phone');
    ok(phone.scroll <= 1, 'the phone office does not scroll sideways');

    const beagle = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const beagleErrs = [];
    beagle.on('pageerror', (e) => beagleErrs.push(String(e).slice(0, 200)));
    await beagle.addInitScript(() => {
      localStorage.setItem('beagle:welcomeSeen-v1', '1');
      localStorage.setItem('beagle:tipsEnabled', '0');
    });
    await beagle.goto(BASE + '/tycoon/play.html?theme=beagle', { waitUntil: 'load', timeout: 30000 });
    await beagle.waitForSelector('#hire-btn', { timeout: 15000 });
    const kennel = await beagle.evaluate(() => ({
      panel: !!document.getElementById('soc2-panel'),
      script: typeof TycoonSoc2 === 'object',
    }));
    ok(!kennel.panel && kennel.script, 'Beagle loads the rules and skips the panel');
    ok(beagleErrs.length === 0, 'beagle has no page errors' + (beagleErrs[0] ? ' — ' + beagleErrs[0] : ''));
  } catch (err) {
    ok(false, err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : String(err));
  } finally {
    ok(errs.length === 0, 'zero page errors' + (errs.length ? ' — ' + errs.slice(0, 3).join(' || ') : ''));
    console.log(`\n${pass} passed, ${fail} failed`);
    await browser.close();
    process.exit(fail ? 1 : 0);
  }
})();
