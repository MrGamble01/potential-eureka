/* Startup Tycoon no longer offers a hostile takeover. Beagle Sim
 * still shares this page, and the climax engine still knows the
 * yard raid. An old office save that stored a takeover charter
 * must load, keep playing, and drop that field on the next write. */
const { chromium } = require('playwright');
const Climax = require('../../js/climax.js');
const Progress = require('../../js/progression.js');

const BASE = process.env.BASE || 'http://127.0.0.1:8099';
let pass = 0, fail = 0;
const ok = (c, n) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };

ok(!Climax.SPECS.tycoon, 'the climax engine no longer carries a tycoon takeover');
ok(!!Climax.SPECS.beagle && Climax.SPECS.beagle.kicker === 'Yard raid', 'Beagle Sim keeps the yard raid spec');
ok(!!Climax.SPECS.hearthvale, 'Hearthvale keeps the Hollow Wolf');
ok(!Progress.ACHIEVEMENTS.some(a => a.id === 'tycoon-takeover'), 'Takeover Beaten is off the Startup Tycoon shelf');
ok(Progress.ACHIEVEMENTS.some(a => a.id === 'beagle-raid'), 'Yard Held stays on the Beagle Sim shelf');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const errors = [];
  async function boot(path, save) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push('console:' + m.text()); });
    await page.addInitScript((payload) => {
      const prefix = payload.path.indexOf('beagle') >= 0 ? 'beagle:' : 'tycoon:';
      localStorage.setItem(prefix + 'welcomeSeen-v1', '1');
      localStorage.setItem(prefix + 'tipsEnabled', '0');
      if (payload.save) localStorage.setItem('startup-tycoon-v7', JSON.stringify(payload.save));
    }, { path, save });
    await page.goto(BASE + path, { waitUntil: 'load', timeout: 45000 });
    await page.waitForSelector('#cash-val', { timeout: 15000 });
    return { context, page };
  }
  try {
    const desk = await boot('/tycoon/play.html');
    const page = desk.page;
    const office = await page.evaluate(() => ({
      clash: !!document.getElementById('clash-btn'),
      chip: !!document.getElementById('clash-chip'),
      text: document.body.innerText,
      upgrades: [...document.querySelectorAll('#upgrades .upg-btn')].map(el => el.dataset.id),
      cash: document.getElementById('cash-val').textContent,
    }));
    ok(!office.clash && !office.chip, 'the office has no takeover button or charter chip');
    ok(!/Hostile takeover/i.test(office.text), 'the office never names a hostile takeover');
    ok(office.upgrades.indexOf('growth') >= 0 && office.upgrades.indexOf('pricing') >= 0, 'core upgrades stay on the desk');
    ok(office.upgrades.indexOf('farmexp') < 0 && office.upgrades.indexOf('marketing') < 0 && office.upgrades.indexOf('speed') < 0,
      'filler upgrades are gone (' + office.upgrades.join(',') + ')');
    ok(office.cash === '400', 'a fresh office still opens with $400');
    await desk.context.close();

    const loaded = await boot('/tycoon/play.html', {
      v: 7, cash: 880, allTimeCash: 1200, savedAt: Date.now(), offlineRatePerSec: 0,
      clash: { charter: true, won: true },
      upgrades: { growth: 2, farmexp: 2, marketing: 3, speed: 4, pricing: 1, gone: 9 },
    });
    const lp = loaded.page;
    await lp.waitForFunction(() => document.getElementById('cash-val').textContent !== '0');
    const restored = await lp.evaluate(() => ({
      cash: Number(String(document.getElementById('cash-val').textContent).replace(/[^0-9.]/g, '')),
      clash: !!document.getElementById('clash-btn'),
      growth: document.querySelector('.upg-btn[data-id="growth"]') && document.querySelector('.upg-btn[data-id="growth"]').innerText,
    }));
    ok(restored.cash >= 880, 'an old save with a takeover charter still loads (' + restored.cash + ')');
    ok(!restored.clash, 'the leftover charter does not put the fight back');
    ok(/Lv 2\/10/.test(restored.growth || ''), 'kept upgrades still restore (' + restored.growth + ')');
    await lp.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    const saved = await lp.evaluate(() => JSON.parse(localStorage.getItem('startup-tycoon-v7')));
    ok(!saved.clash, 'the next save drops the leftover takeover field');
    ok(saved.upgrades && saved.upgrades.growth === 2 && saved.upgrades.farmexp == null && saved.upgrades.marketing == null,
      'the next save keeps core upgrades and drops filler ids');
    await loaded.context.close();

    const yard = await boot('/tycoon/play.html?theme=beagle');
    const yp = yard.page;
    const kennel = await yp.evaluate(() => ({
      clash: !!document.getElementById('clash-btn'),
      title: document.title,
      cash: document.getElementById('cash-val').textContent,
    }));
    ok(!kennel.clash, 'Beagle Sim shares the office and does not grow a takeover button');
    ok(Number(String(kennel.cash).replace(/[^0-9.]/g, '')) > 0, 'the kennel still opens (' + kennel.cash + ')');
    await yard.context.close();
  } catch (e) {
    ok(false, 'takeover cleanup: ' + String(e && e.message || e).split('\n')[0]);
  } finally {
    await browser.close();
  }
  ok(errors.length === 0, 'no page errors' + (errors.length ? ' — ' + errors[0] : ''));
  console.log('\n=== ' + pass + ' passed, ' + fail + ' failed ===');
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
