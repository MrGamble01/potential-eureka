/* Tech debt meter on the live office.
 *
 *  A. A saved meter shows on the laptop, with the union joke.
 *  B. Pay it down sticks across reload.
 *  C. An in-progress outage shows the banner and the deal hit.
 *  D. A phone can tap the button. Beagle Sim grows no panel.
 *  Z. Zero page errors.
 */
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:8099';
let pass = 0, fail = 0;
const ok = (c, n) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };

function seed() {
  localStorage.setItem('tycoon:welcomeSeen-v1', '1');
  localStorage.setItem('tycoon:tipsEnabled', '0');
  if (localStorage.getItem('debt-test-outage') === '1') {
    try {
      const saved = JSON.parse(localStorage.getItem('startup-tycoon-v7') || '{}');
      const seen = typeof saved.totalFeaturesShipped === 'number' ? saved.totalFeaturesShipped : 0;
      saved.techDebt = { v: 1, debt: 80, paying: false, penalty: 14, seen: seen, window: [] };
      saved.savedAt = Date.now();
      saved.offlineRatePerSec = 0;
      localStorage.setItem('startup-tycoon-v7', JSON.stringify(saved));
    } catch (e) {}
    localStorage.removeItem('debt-test-outage');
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
    totalUsers: 40,
    techDebt: { v: 1, debt: 24, paying: false, penalty: 0, seen: 0, window: [] },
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
    await page.waitForSelector('#debt-panel', { timeout: 15000 });
    await page.waitForFunction(() => {
      const n = parseInt(document.getElementById('debt-pct').textContent, 10);
      return n >= 20;
    }, { timeout: 10000 });

    const intro = await page.evaluate(() => {
      const panel = document.getElementById('debt-panel');
      panel.scrollIntoView({ block: 'center' });
      const r = panel.getBoundingClientRect();
      const btn = document.getElementById('debt-pay');
      return {
        pct: document.getElementById('debt-pct').textContent,
        quip: document.getElementById('debt-quip').textContent,
        line: document.getElementById('debt-line').textContent,
        button: btn.textContent,
        disabled: btn.disabled,
        chip: document.getElementById('debt-chip-label').textContent,
        onScreen: r.height > 40 && r.top < 760 && r.bottom > 40 && r.left >= -2 && r.left < 400,
        scroll: document.documentElement.scrollWidth - innerWidth,
      };
    });
    ok(intro.quip === 'the TODO comments unionized', 'the union joke is on the card (' + intro.quip + ')');
    ok(Number(intro.pct) >= 20, 'the meter is carrying debt (' + intro.pct + ')');
    ok(intro.button === 'Pay it down' && !intro.disabled, 'paydown can start (' + intro.button + ')');
    ok(/Debt/.test(intro.chip), 'the header chip names the debt (' + intro.chip + ')');
    ok(intro.onScreen, 'the meter is on the laptop screen');
    ok(intro.scroll <= 1, 'the office does not scroll sideways (' + intro.scroll + ')');

    await page.click('#debt-pay');
    await page.waitForFunction(() => document.getElementById('debt-line').textContent.indexOf('0.55') !== -1);
    if (process.env.DEBT_SHOT) await page.screenshot({ path: process.env.DEBT_SHOT });
    const paying = await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('startup-tycoon-v7') || '{}');
      return {
        line: document.getElementById('debt-line').textContent,
        button: document.getElementById('debt-pay').textContent,
        paying: !!(saved.techDebt && saved.techDebt.paying),
        debt: saved.techDebt ? saved.techDebt.debt : null,
      };
    });
    ok(/0\.55/.test(paying.line), 'paying down slows shipping (' + paying.line + ')');
    ok(paying.button === 'Back to shipping', 'the button offers a way back (' + paying.button + ')');
    ok(paying.paying && paying.debt > 0, 'the paydown is in the save (' + paying.debt + ')');

    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#debt-panel');
    await page.waitForFunction(() => document.getElementById('debt-pay').textContent === 'Back to shipping');
    const kept = await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('startup-tycoon-v7') || '{}');
      return {
        paying: !!(saved.techDebt && saved.techDebt.paying),
        workers: Array.isArray(saved.ideaWorkers) ? saved.ideaWorkers.length : saved.ideaWorkers,
        cash: saved.cash,
      };
    });
    ok(kept.paying, 'reload keeps the paydown');
    ok(kept.workers === 3 && kept.cash > 0, 'the rest of the save is still there');

    await page.evaluate(() => localStorage.setItem('debt-test-outage', '1'));
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#debt-outage');
    await page.waitForFunction(() => {
      const el = document.getElementById('debt-outage');
      return el && !el.hidden && /TODO/.test(el.textContent);
    });
    const outage = await page.evaluate(() => {
      const panel = document.getElementById('debt-panel');
      panel.scrollIntoView({ block: 'center' });
      const banner = document.getElementById('debt-outage');
      const saved = JSON.parse(localStorage.getItem('startup-tycoon-v7') || '{}');
      return {
        banner: banner.textContent,
        line: document.getElementById('debt-line').textContent,
        pct: document.getElementById('debt-pct').textContent,
        hidden: banner.hidden,
        workers: Array.isArray(saved.ideaWorkers) ? saved.ideaWorkers.length : saved.ideaWorkers,
      };
    });
    ok(!outage.hidden && /TODO comments unionized/.test(outage.banner), 'the outage banner names the joke');
    ok(/0\.70/.test(outage.line), 'the outage cuts deals (' + outage.line + ')');
    ok(Number(outage.pct) >= 70, 'the meter is in the red (' + outage.pct + ')');
    ok(outage.workers === 3, 'the outage reload kept the team');
    if (process.env.DEBT_OUTAGE_SHOT) await page.screenshot({ path: process.env.DEBT_OUTAGE_SHOT });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('#sidebar-toggle');
    await page.waitForFunction(() => document.getElementById('left-panel').classList.contains('open'));
    const phone = await page.evaluate(() => {
      const btn = document.getElementById('debt-pay');
      const r = btn.getBoundingClientRect();
      const chip = getComputedStyle(document.getElementById('debt-chip')).display;
      return { h: r.height, w: r.width, chip, scroll: document.documentElement.scrollWidth - innerWidth };
    });
    ok(phone.h >= 44 && phone.w >= 44, 'the phone pay button is tappable (' + Math.round(phone.w) + '×' + Math.round(phone.h) + ')');
    ok(phone.chip === 'none', 'the header chip steps aside on a phone');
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
      panel: !!document.getElementById('debt-panel'),
      script: typeof TycoonTechDebt === 'object',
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
