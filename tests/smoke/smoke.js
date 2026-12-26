/*
 * Smoke: load every game and every static page, confirm it renders and
 * reaches a started state, and fail on a product console error or an
 * uncaught exception.
 *
 * This file lives outside tests/headless/ so the battery's suite discovery
 * does not have to list it. Run it with tests/smoke/run.sh.
 *
 * A console line is environmental only when this sandbox (or a rate limit)
 * explains it: cross-origin network failures, the studio's GitHub fetches,
 * and the optional local chat backend on localhost:3001. Same-origin
 * failures and every pageerror still fail the run.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const BASE = process.env.BASE || 'http://127.0.0.1:8123';
const BASE_ORIGIN = new URL(BASE).origin;

const PAINT_JS = `window.__smokePaint = function (sel) {
  var c = document.querySelector(sel);
  if (!c || c.width < 8 || c.height < 8) return null;
  var ctx = null;
  try { ctx = c.getContext('2d'); } catch (e) { ctx = null; }
  if (!ctx) return null;
  var data = ctx.getImageData(0, 0, c.width, c.height).data;
  var pixels = data.length / 4;
  var step = Math.max(1, Math.floor(pixels / 2500));
  var colors = {};
  var n = 0;
  var hash = 2166136261;
  for (var p = 0; p < pixels; p += step) {
    var i = p * 4;
    var r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
    hash ^= (r + (g << 8) + (b << 16) + (a << 24)) >>> 0;
    hash = Math.imul(hash, 16777619);
    if (a > 16) {
      var key = (r & 240) + ((g & 240) << 8) + ((b & 240) << 16);
      if (!colors[key]) { colors[key] = 1; n++; }
    }
  }
  return { colors: n, hash: hash >>> 0, w: c.width, h: c.height };
};
window.__smokeGl = function (sel) {
  var list = sel ? [document.querySelector(sel)] : Array.prototype.slice.call(document.querySelectorAll('canvas'));
  var c = null;
  for (var i = 0; i < list.length; i++) {
    var el = list[i];
    if (el && el.clientWidth > 200 && el.clientHeight > 150) { c = el; break; }
  }
  if (!c) return null;
  var gl = c.getContext('webgl2') || c.getContext('webgl');
  return { w: c.clientWidth, h: c.clientHeight, gl: !!(gl && !gl.isContextLost()) };
};`;

function isCrossOrigin(text) {
  const m = text.match(/https?:\/\/[^\s)'"]+/);
  if (!m) return false;
  try { return new URL(m[0]).origin !== BASE_ORIGIN; } catch (e) { return false; }
}

function isEnvironmental(text) {
  const t = String(text || '');
  if (/localhost:3001/.test(t) && /ERR_|Failed to load resource|ECONNREFUSED|fetch/i.test(t)) return true;
  if (/fonts\.(googleapis|gstatic)\.com/.test(t) && /ERR_|Failed to load resource/.test(t)) return true;
  if (/api\.github\.com/.test(t) && /ERR_|Failed to load resource|403|429|rate/i.test(t)) return true;
  if (/^Failed to load resource: net::ERR_(CONNECTION_RESET|CERT_AUTHORITY_INVALID|CONNECTION_REFUSED|NAME_NOT_RESOLVED|INTERNET_DISCONNECTED|ABORTED|TIMED_OUT)$/.test(t.trim())) return true;
  if (/net::ERR_(CONNECTION_RESET|CERT_AUTHORITY_INVALID|CONNECTION_REFUSED|NAME_NOT_RESOLVED|INTERNET_DISCONNECTED|ABORTED|TIMED_OUT)/.test(t) && isCrossOrigin(t)) return true;
  return false;
}

function hubCanvas(spec) {
  return {
    name: spec.name,
    view: spec.view,
    path: '/#' + spec.view,
    check: (page) => assertHubCanvas(page, spec),
  };
}

async function paint(page, sel) {
  return page.evaluate((s) => window.__smokePaint(s), sel);
}

async function assertPainted(page, sel, label) {
  await page.waitForFunction((s) => {
    const stats = window.__smokePaint(s);
    return !!(stats && stats.colors >= 2);
  }, sel, { timeout: 15000 });
  const stats = await paint(page, sel);
  if (!stats || stats.colors < 2) {
    throw new Error(`${label} did not render (${JSON.stringify(stats)})`);
  }
  return stats;
}

async function assertMoves(page, sel, fromHash, label) {
  try {
    await page.waitForFunction(({ s, hash }) => {
      const stats = window.__smokePaint(s);
      return !!(stats && stats.colors >= 2 && stats.hash !== hash);
    }, { s: sel, hash: fromHash }, { timeout: 4000 });
  } catch (e) {
    throw new Error(`${label} did not start (the canvas did not change after the start control)`);
  }
}

async function assertHubCanvas(page, spec) {
  const sel = spec.canvas;
  await page.waitForSelector(`#view-${spec.view}.active ${sel}`, { timeout: 15000 });
  const first = await assertPainted(page, sel, spec.name);
  await page.waitForTimeout(220);
  const mid = await paint(page, sel);
  await spec.start(page);
  if (spec.proof === 'level') {
    const after = await paint(page, sel);
    if (!after || after.colors < 2) throw new Error(`${spec.name} canvas went blank`);
    const level = (await page.locator('#crate-level').innerText()).trim();
    if (!/^\d+$/.test(level)) throw new Error(`${spec.name} did not start a level (got ${JSON.stringify(level)})`);
    return;
  }
  const origin = mid ? mid.hash : first.hash;
  await assertMoves(page, sel, origin, spec.name);
}

function press(key) {
  return (page) => page.keyboard.press(key);
}
function clickSel(sel) {
  return (page) => page.locator(sel).click();
}

const TARGETS = [
  hubCanvas({ name: 'Snake', view: 'snake', canvas: '#snake-canvas', start: clickSel('#view-snake button.primary') }),
  hubCanvas({ name: 'Light Cycles', view: 'lightcycles', canvas: '#cycles-canvas', start: press(' ') }),
  hubCanvas({ name: 'Pong++', view: 'pong', canvas: '#pong-canvas', start: clickSel('#pong-canvas') }),
  hubCanvas({ name: 'Stacker', view: 'stacker', canvas: '#stacker-canvas', start: clickSel('#stacker-canvas') }),
  hubCanvas({
    name: 'Crate Escape',
    view: 'crateescape',
    canvas: '#crate-canvas',
    proof: 'level',
    start: press('ArrowRight'),
  }),
  hubCanvas({ name: 'Vector Defense', view: 'vectordefense', canvas: '#vd-canvas', start: clickSel('#vd-canvas') }),
  hubCanvas({ name: 'Word Cascade', view: 'wordcascade', canvas: '#wc-canvas', start: clickSel('#wc-canvas') }),
  hubCanvas({ name: 'Memory Matrix', view: 'memorymatrix', canvas: '#mm-canvas', start: clickSel('#mm-canvas') }),
  hubCanvas({ name: 'Inkflip', view: 'inkflip', canvas: '#inkflip-canvas', start: press('ArrowRight') }),
  hubCanvas({ name: 'Gutterlight', view: 'gutterlight', canvas: '#gutter-canvas', start: press('ArrowRight') }),
  hubCanvas({
    name: 'Maze Runner',
    view: 'maze',
    canvas: '#maze-canvas',
    start: async (page) => {
      for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
        await page.keyboard.press(key);
      }
    },
  }),
  hubCanvas({ name: 'Tetris', view: 'tetris', canvas: '#tetris-canvas', start: clickSel('#view-tetris button.primary') }),
  hubCanvas({ name: '2048', view: '2048', canvas: '#g2048-canvas', start: clickSel('#view-2048 button.primary') }),
  hubCanvas({ name: 'Neon Breaker', view: 'breakout', canvas: '#breakout-canvas', start: clickSel('#view-breakout button.primary') }),
  hubCanvas({ name: 'Drop Four', view: 'connect4', canvas: '#c4-canvas', start: clickSel('#c4-canvas') }),
  hubCanvas({ name: 'Minefield', view: 'minesweeper', canvas: '#mines-canvas', start: clickSel('#mines-canvas') }),
  hubCanvas({ name: 'Vector Storm', view: 'asteroids', canvas: '#asteroids-canvas', start: clickSel('#view-asteroids button.primary') }),
  {
    name: 'Game of Life',
    view: 'life',
    path: '/#life',
    check: async (page) => {
      await page.waitForSelector('#view-life.active #life-canvas', { timeout: 15000 });
      await page.locator('#view-life button', { hasText: /^Glider$/ }).click();
      const first = await assertPainted(page, '#life-canvas', 'Game of Life');
      await page.locator('#life-play-btn').click();
      await page.waitForFunction(() => document.getElementById('life-play-btn').textContent === 'Pause');
      await assertMoves(page, '#life-canvas', first.hash, 'Game of Life');
    },
  },
  {
    name: 'Word Five',
    view: 'word5',
    path: '/#word5',
    check: async (page) => {
      await page.waitForSelector('#view-word5.active #word5-grid .w5-tile', { timeout: 15000 });
      const tiles = await page.locator('#word5-grid .w5-tile').count();
      const keys = await page.locator('#word5-kb button.w5-key').count();
      if (tiles < 30) throw new Error(`Word Five rendered ${tiles} tiles, expected 30`);
      if (keys < 28) throw new Error(`Word Five keyboard rendered ${keys} keys`);
      await page.locator('#word5-kb button.w5-key', { hasText: /^A$/ }).click();
      await page.waitForFunction(() => document.getElementById('w5-0-0').textContent === 'A');
    },
  },
  {
    name: 'Arcade hub',
    view: 'arcade',
    path: '/#arcade',
    check: async (page) => {
      await page.waitForSelector('#view-arcade.active .arcade-card', { timeout: 15000 });
      const cards = await page.locator('#view-arcade .arcade-card').count();
      const flagship = await page.locator('a.arcade-flagship').count();
      if (cards !== 9) throw new Error(`hub rendered ${cards} cards`);
      const churn = await page.locator('#view-arcade a.arcade-card[href="games/pm-date/"]').count();
      if (churn !== 1) throw new Error('hub did not list Churn & Yearn');
      if (flagship !== 0) throw new Error('hub still rendered the old hero billboard');
      const kicker = (await page.locator('#view-arcade .arcade-hero-kicker').innerText()).trim();
      if (!/INDEPENDENT GAME STUDIO/i.test(kicker)) throw new Error(`hub kicker was ${JSON.stringify(kicker)}`);
      const ash = await page.locator('#view-arcade a.arcade-card[href="games/ashmarch/"]').count();
      if (ash !== 1) throw new Error('hub did not keep Ashmarch');
      const banned = await page.locator('#view-arcade a[href="drug-lab.html"], #view-arcade a[href="agentic-os.html"], #view-arcade a[href="homeless-village.html"], #view-arcade a[href="games/grow-op/"]').count();
      if (banned) throw new Error('hub still links a hidden game');
    },
  },
  {
    name: 'Dashboard',
    view: 'dashboard',
    path: '/#dashboard',
    check: async (page) => {
      await page.waitForSelector('#view-dashboard.active #clock-time', { timeout: 15000 });
      await page.waitForFunction(() => {
        const t = document.getElementById('clock-time');
        return t && t.textContent && t.textContent !== '--:--:--';
      });
    },
  },
  {
    name: 'Productivity',
    view: 'productivity',
    path: '/#productivity',
    check: async (page) => {
      await page.waitForSelector('#view-productivity.active #pomo-toggle', { timeout: 15000 });
      const before = (await page.locator('#pomo-time').innerText()).trim();
      if (!/^\d+:\d\d$/.test(before)) throw new Error(`pomodoro did not render (${before})`);
      await page.locator('#pomo-toggle').click();
      await page.waitForFunction(() => document.getElementById('pomo-toggle').textContent === 'Pause');
    },
  },
  {
    name: 'Studio Crew',
    view: 'orgchart',
    path: '/#orgchart',
    check: async (page) => {
      await page.waitForSelector('#view-orgchart.active #orgchart-canvas', { timeout: 15000 });
      await assertPainted(page, '#orgchart-canvas', 'Studio Crew');
    },
  },
  {
    name: 'Personal',
    view: 'personal',
    path: '/#personal',
    check: async (page) => {
      await page.waitForSelector('#view-personal.active #lock-btn', { timeout: 15000 });
      const label = (await page.locator('#lock-subtitle').innerText()).trim();
      if (!/ACCESS CODE/i.test(label)) throw new Error(`lock screen did not render (${label})`);
    },
  },
  {
    name: 'Hall of Fame',
    view: 'halloffame',
    path: '/#halloffame',
    check: async (page) => {
      await page.waitForSelector('#view-halloffame.active #hof-board .hof-row', { timeout: 15000 });
      const rows = await page.locator('#hof-board .hof-row').count();
      if (rows !== 9) throw new Error(`Hall of Fame rendered ${rows} rows, expected 9`);
      await assertHofToasts(page);
    },
  },
  {
    name: 'Trophy Room',
    view: 'trophy',
    path: '/#trophy',
    check: async (page) => {
      await page.waitForSelector('#view-trophy.active .trophy-card', { timeout: 15000 });
      const cards = await page.locator('.trophy-card').count();
      if (cards < 20) throw new Error(`Trophy room rendered ${cards} cards`);
      const chip = (await page.locator('#career-chip').innerText()).replace(/\s+/g, ' ').trim();
      if (!/Lv 1/.test(chip)) throw new Error(`career chip did not render (${chip})`);
    },
  },
  {
    name: '404',
    path: '/404.html',
    file: '404.html',
    check: async (page) => {
      await page.waitForSelector('.notfound-code', { timeout: 10000 });
      const code = (await page.locator('.notfound-code').innerText()).trim();
      if (code !== '404') throw new Error(`404 page rendered ${JSON.stringify(code)}`);
    },
  },
  {
    name: 'Age of War',
    path: '/ageofwar/index.html',
    file: 'ageofwar/index.html',
    check: async (page) => {
      await page.waitForSelector('#aow-canvas', { timeout: 20000 });
      const first = await assertPainted(page, '#aow-canvas', 'Age of War');
      await page.locator('#aow-welcome-close').click({ timeout: 8000 });
      await page.waitForFunction(() => {
        const m = document.getElementById('aow-welcome-modal');
        return m && getComputedStyle(m).display === 'none';
      });
      const gold = (await page.locator('#aow-gold').innerText()).trim();
      if (!/^\d+$/.test(gold)) throw new Error(`Age of War gold did not start (${gold})`);
      await assertMoves(page, '#aow-canvas', first.hash, 'Age of War');
    },
  },
  {
    name: 'Startup Tycoon',
    path: '/tycoon/index.html',
    file: 'tycoon/index.html',
    check: async (page) => {
      await page.waitForSelector('a.play-btn[href="/tycoon/play.html"]', { timeout: 10000 });
      const title = await page.title();
      if (!/Tycoon/i.test(title)) throw new Error(`landing title was ${JSON.stringify(title)}`);
    },
  },
  {
    name: 'Startup Tycoon play',
    path: '/tycoon/play.html',
    file: 'tycoon/play.html',
    check: (page) => assertTycoon(page, 'Startup Tycoon'),
  },
  {
    name: 'Beagle Sim',
    path: '/tycoon/play.html?theme=beagle',
    file: 'tycoon/play.html',
    check: (page) => assertTycoon(page, 'Beagle Sim'),
  },
  {
    name: 'Grow Op',
    path: '/drug-lab.html',
    file: 'drug-lab.html',
    check: async (page) => {
      await page.locator('#diff-careful').click({ timeout: 20000 });
      await page.locator('#intro-go').click({ timeout: 8000 });
      await page.waitForFunction(() => {
        const d = document.getElementById('diff-modal');
        const i = document.getElementById('intro-modal');
        return d && !d.classList.contains('open') && i && !i.classList.contains('open');
      });
      await assertGl(page, 'Grow Op');
      const cash = (await page.locator('#cash-val').innerText()).replace(/[^0-9]/g, '');
      if (!cash) throw new Error('Grow Op cash HUD did not render');
    },
  },
  {
    name: 'Grow Op Cartel Tycoon',
    path: '/games/grow-op/index.html',
    file: 'games/grow-op/index.html',
    check: async (page) => {
      await page.waitForSelector('#phaser-mount canvas', { timeout: 20000 });
      const first = await assertPainted(page, '#phaser-mount canvas', 'Grow Op Cartel Tycoon');
      await page.locator('#btn-start-operation').click({ timeout: 8000 });
      await page.waitForFunction(() => {
        const m = document.getElementById('title-modal');
        return m && m.hidden === true;
      });
      const dirty = (await page.locator('#dirty-cash-val').innerText()).replace(/[^0-9]/g, '');
      const clean = (await page.locator('#clean-cash-val').innerText()).replace(/[^0-9]/g, '');
      if (!dirty || !clean) throw new Error('Grow Op Cartel Tycoon cash HUD did not render');
      await assertMoves(page, '#phaser-mount canvas', first.hash, 'Grow Op Cartel Tycoon');
    },
  },
  {
    name: 'Homeless Village',
    path: '/homeless-village.html',
    file: 'homeless-village.html',
    check: async (page) => {
      await page.waitForSelector('#three-canvas', { timeout: 20000 });
      await page.locator('#intro-go').click({ timeout: 8000 });
      await page.waitForFunction(() => !document.getElementById('intro-modal').classList.contains('open'));
      await assertGl(page, 'Homeless Village', '#three-canvas');
      const days = (await page.locator('#days-counter').innerText()).trim();
      if (!/Days Survived:\s*\d+/.test(days)) throw new Error(`camp did not start (${days})`);
    },
  },
  {
    name: 'Homeless Village (Phaser)',
    path: '/games/homeless-village/index.html',
    file: 'games/homeless-village/index.html',
    check: async (page) => {
      await page.waitForSelector('#hv-title', { timeout: 20000 });
      await page.locator('#hv-play').click({ timeout: 15000 });
      await page.waitForSelector('#hv-hud', { timeout: 15000 });
      const goal = (await page.locator('#hv-goal').innerText()).trim();
      if (!goal) throw new Error('mission missing');
      const box = await page.locator('#game canvas').boundingBox();
      if (!box || box.width < 80 || box.height < 80) throw new Error('camp canvas missing');
      const scroll = await page.evaluate(() => ({
        dw: document.documentElement.scrollWidth,
        dh: document.documentElement.scrollHeight,
        w: innerWidth,
        h: innerHeight
      }));
      if (scroll.dw > scroll.w + 1 || scroll.dh > scroll.h + 1) {
        throw new Error('page scrolls ' + scroll.dw + '×' + scroll.dh + ' in ' + scroll.w + '×' + scroll.h);
      }
    },
  },
  {
    name: 'Hearthvale',
    path: '/hearthvale.html',
    file: 'hearthvale.html',
    check: async (page) => {
      await page.waitForSelector('#game', { timeout: 20000 });
      await assertPainted(page, '#game', 'Hearthvale');
      await page.locator('#welcome-close').click({ timeout: 8000 });
      await page.waitForFunction(() => !document.getElementById('welcome').classList.contains('show'));
      const gold = (await page.locator('#r-gold').innerText()).replace(/[^0-9]/g, '');
      if (!gold) throw new Error('Hearthvale gold did not render after Begin building');
      if (await page.locator('#stillroom').count() !== 1) throw new Error('Hearthvale stillroom board is missing');
      if (await page.locator('#hollow').count() !== 1) throw new Error('Hearthvale hollow is missing');
      await page.locator('#buildtabs button', { hasText: 'Industry' }).click();
      const still = page.locator('#buildbar .btn[data-type="stillroom"]');
      await still.waitFor({ timeout: 8000 });
      if (!(await still.evaluate(el => el.classList.contains('locked')))) {
        throw new Error('Stillroom should stay locked until the town grows');
      }
      await page.locator('#buildtabs button', { hasText: 'Town' }).click();
      for (const type of ['watchtower', 'beacon']) {
        if (await page.locator(`#buildbar .btn[data-type="${type}"]`).count() !== 1) {
          throw new Error(`Hearthvale ${type} is missing from the build bar`);
        }
      }
    },
  },
  {
    name: 'Voxel Isle',
    path: '/voxel-garden.html',
    file: 'voxel-garden.html',
    check: async (page) => {
      await page.locator('#helpClose').click({ timeout: 20000 });
      await page.waitForFunction(() => !document.getElementById('helpOv').classList.contains('open'));
      await assertGl(page, 'Voxel Isle');
      const coins = (await page.locator('#coins').innerText()).trim();
      if (!/^\d+$/.test(coins)) throw new Error(`Voxel Isle coins did not render (${coins})`);
    },
  },
  {
    name: 'Ashmarch',
    path: '/games/ashmarch/index.html',
    file: 'games/ashmarch/index.html',
    check: async (page) => {
      await page.waitForSelector('#player-name', { timeout: 15000 });
      await page.locator('[data-book="lumenferry"]').click();
      const ferry = (await page.locator('.party-intro').innerText());
      if (!/Bram Holt/.test(ferry) || !/Ness Kite/.test(ferry) || !/Pell/.test(ferry)) {
        throw new Error('Lumenferry party did not render');
      }
      await page.locator('[data-book="ashmarch"]').click();
      const ashParty = (await page.locator('.party-intro').innerText());
      if (!/Mara Voss/.test(ashParty) || !/Ivo Quill/.test(ashParty) || !/Sable/.test(ashParty)) {
        throw new Error('Ashmarch party did not render');
      }
      await page.locator('#player-name').fill('Nim');
      await page.locator('#motive').fill('To pay a debt');
      await page.locator('#ash-begin button[type="submit"]').click();
      await page.waitForSelector('#ash-transcript .narration p', { timeout: 15000 });
      const before = (await page.locator('#ash-transcript .narration').innerText()).trim();
      if (before.length < 40) throw new Error('Ashmarch did not narrate (' + before.length + ' chars)');
      if (!/Chronicle/i.test(await page.locator('.brand').innerText())) throw new Error('Chronicle is missing');
      const journal = (await page.locator('#ash-journal').innerText()).trim();
      if (journal.length < 8) throw new Error('Journal did not open');
      const plate = await page.locator('#ash-plate').getAttribute('src');
      if (!plate || !plate.startsWith('data:image/svg+xml')) throw new Error('Scene plate is not an SVG');
      const colors = new Set((decodeURIComponent(plate).match(/#[0-9a-fA-F]{3,8}/g) || []));
      if (colors.size < 2) throw new Error('Scene plate has ' + colors.size + ' colors');
      await page.locator('#ash-choices button').first().click();
      await page.waitForFunction((text) => {
        const el = document.querySelector('#ash-transcript .narration');
        return el && el.textContent && el.textContent.trim() !== text;
      }, before);
    },
  },
  {
    name: 'The Ledger',
    path: '/games/ledger/index.html',
    file: 'games/ledger/index.html',
    check: async (page) => {
      await page.locator('#haul').selectOption('mara');
      await page.locator('#drop').selectOption('ivo');
      await page.waitForFunction(() => {
        const cash = document.getElementById('cash');
        return cash && Number((cash.textContent || '').replace(/\D/g, '')) > 100;
      }, null, { timeout: 8000 });
      const mid = Number(((await page.locator('#cash').innerText()) || '').replace(/\D/g, ''));
      await page.locator('#pause').click();
      await page.waitForTimeout(900);
      const held = Number(((await page.locator('#cash').innerText()) || '').replace(/\D/g, ''));
      if (held !== mid) throw new Error('The Ledger kept paying while paused (' + mid + ' → ' + held + ')');
      if ((await page.locator('#pause').innerText()).trim() !== 'Resume') throw new Error('Pause did not arm resume');
    },
  },
  {
    name: 'Churn & Yearn',
    path: '/games/pm-date/index.html',
    file: 'games/pm-date/index.html',
    check: async (page) => {
      await page.waitForSelector('#title-card:not([hidden]) #start');
      if ((await page.locator('#stage-label').innerText()).trim() !== 'Enemies') {
        throw new Error('the meter did not open on Enemies');
      }
      await page.locator('#start').click();
      await page.waitForFunction(() => /renewal call|Jordan Hale/i.test(document.getElementById('line-live').textContent || ''));
      const choice = page.locator('#choices .choice');
      if (await choice.count()) throw new Error('the first line opened on choices');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (overflow > 1) throw new Error('Churn & Yearn scrolls sideways by ' + overflow + 'px');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => /Start over/i.test(document.getElementById('line-live').textContent || ''));
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !/Start over/i.test(document.getElementById('line').textContent || ''));
      for (let i = 0; i < 40; i++) {
        if (await page.locator('#choices .choice').count()) break;
        await page.keyboard.press('Space');
      }
      if (!(await page.locator('#choices .choice').count())) throw new Error('Churn & Yearn never reached a choice');
      await page.keyboard.press('ArrowDown');
      const moved = await page.evaluate(() => (document.activeElement && document.activeElement.textContent) || '');
      if (!/Own the outage/i.test(moved)) throw new Error('ArrowDown did not focus the first line (' + moved + ')');
      await page.keyboard.press('ArrowDown');
      const second = await page.evaluate(() => (document.activeElement && document.activeElement.textContent) || '');
      if (!/Ask what a save looks like/i.test(second)) throw new Error('ArrowDown did not move to the second line (' + second + ')');
      await page.keyboard.press('3');
      await page.waitForFunction(() => /Legal can have you|auto-renew/i.test(document.getElementById('line-live').textContent || document.getElementById('line').textContent || ''));
      for (let i = 0; i < 40; i++) {
        if (await page.locator('#choices .choice').filter({ hasText: 'Play again' }).count()) break;
        await page.keyboard.press('Space');
      }
      if (!(await page.locator('#choices .choice').filter({ hasText: 'Play again' }).count())) {
        throw new Error('Churn & Yearn did not reach the ending');
      }
      const meter = await page.evaluate(() => {
        const fill = document.getElementById('meter-fill');
        return {
          num: (document.getElementById('meter-num').textContent || '').trim(),
          empty: fill.classList.contains('is-empty'),
          width: fill.getBoundingClientRect().width,
        };
      });
      if (meter.num !== '0' || !meter.empty || meter.width > 1) {
        throw new Error('churn meter stayed painted: ' + JSON.stringify(meter));
      }
      await page.locator('#line').focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('#title-card:not([hidden]) #start');
      const leftover = await page.evaluate(() => localStorage.getItem('pmdate-v1'));
      if (leftover) throw new Error('Play again left a save behind');
    },
  },
  phoneTarget('Phone 390×844', { width: 390, height: 844 }),
  phoneTarget('Phone 375×667', { width: 375, height: 667 }),
  phoneTarget('Phone 844×390', { width: 844, height: 390 }),
  {
    name: 'Play fit',
    path: '/',
    check: (page) => assertPlayFit(page),
  },
  {
    name: 'Flagship HUD',
    path: '/ageofwar/index.html',
    mobile: true,
    viewport: { width: 390, height: 844 },
    check: (page) => assertFlagshipHud(page),
  },
  {
    name: 'Tetris Gutterlight keys',
    path: '/#tetris',
    check: (page) => assertTetrisGutterKeys(page),
  },
  {
    name: 'Flagship five keys',
    path: '/#crateescape',
    check: (page) => assertFlagshipFiveKeys(page),
  },
  {
    name: 'Eureka Studio',
    path: '/agentic-os.html',
    file: 'agentic-os.html',
    check: async (page) => {
      // The island loop starts before GitHub answers. The splash stays up
      // until that sync settles, and headless Chromium can leave the
      // request hanging when it cannot reach api.github.com. A live scene
      // is the start signal; a three.js load failure is not.
      await page.waitForSelector('#world canvas', { timeout: 20000 });
      await assertGl(page, 'Eureka Studio', '#world canvas');
      const status = (await page.locator('#splash .s').innerText()).trim();
      if (/failed to load/i.test(status)) throw new Error(status);
      const title = (await page.locator('#splash .t').innerText()).trim();
      if (title !== 'EUREKA STUDIO') throw new Error(`studio splash rendered ${JSON.stringify(title)}`);
    },
  },
];

async function assertGl(page, label, sel) {
  await page.waitForFunction((s) => {
    const info = window.__smokeGl(s || '');
    return !!(info && info.gl);
  }, sel || '', { timeout: 15000 });
  const info = await page.evaluate((s) => window.__smokeGl(s || ''), sel || '');
  if (!info || !info.gl) throw new Error(`${label} WebGL scene did not start (${JSON.stringify(info)})`);
}

async function assertTycoon(page, expectedTitle) {
  await page.waitForFunction(() => document.title && document.title.length > 0, null, { timeout: 20000 });
  const title = await page.title();
  if (title !== expectedTitle) throw new Error(`title was ${JSON.stringify(title)}, expected ${expectedTitle}`);
  await page.locator('#welcome-start-btn').click({ timeout: 15000 });
  await page.waitForFunction(() => !document.getElementById('welcome-modal').classList.contains('open'));
  await assertGl(page, expectedTitle);
  const cash = (await page.locator('#cash-val').innerText()).replace(/[^0-9]/g, '');
  if (!cash) throw new Error(`${expectedTitle} cash HUD did not render`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (overflow > 1) throw new Error(`${expectedTitle} scrolls sideways by ${overflow}px`);
  await page.keyboard.press('?');
  await page.waitForSelector('#help-modal.open');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('help-modal').classList.contains('open'));
  if (expectedTitle === 'Startup Tycoon') {
    await page.locator('#hire-btn').click();
    await page.waitForFunction(() => {
      const t = document.getElementById('emp-count');
      return t && /^\s*1\s*\//.test(t.textContent || '');
    });
    const tip = page.locator('#tip-modal.open #tip-ok');
    if (await tip.count()) await tip.click();
    await page.locator('.fire-btn').first().click();
    await page.waitForSelector('#fire-modal.open');
    await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'fire-cancel');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.getElementById('fire-modal').classList.contains('open'));
    const kept = await page.locator('#emp-count').innerText();
    if (!/^\s*1\s*\//.test(kept)) throw new Error(expectedTitle + ' Enter on Keep them fired the hire (' + kept + ')');
  }
  if (expectedTitle === 'Beagle Sim') await assertBeagle(page);
  else {
    const yards = await page.locator('#bgl-yard').count();
    if (yards) throw new Error('Startup Tycoon rendered the Beagle yard');
    const saved = await page.evaluate(() => localStorage.getItem('beagle:yard'));
    if (saved) throw new Error('Startup Tycoon wrote a Beagle yard save');
  }
}

async function assertBeagle(page) {
  await page.waitForFunction(() => window.__beagle && window.__beagle.ready === true);
  const base = await page.evaluate(() => window.__beagle.workMult());
  if (Math.abs(base - 1) > 0.001) throw new Error('fresh pack speed was ' + base);
  const hint = (await page.locator('#bgl-banner').innerText()).trim();
  if (!/dirt/i.test(hint)) throw new Error('yard hint was ' + JSON.stringify(hint));
  const solo = await page.evaluate(() => window.__beagle.park());
  if (solo.unlocked) throw new Error('dog park opened before Scout');
  if (!solo.companions[0] || !solo.companions[0].stray) throw new Error('solo visit had no stray companion ' + JSON.stringify(solo.companions));

  await page.locator('#hire-btn').click();
  await page.waitForFunction(() => {
    const t = document.getElementById('emp-count');
    return t && /^\s*1\s*\//.test(t.textContent || '');
  });
  const dogs = await page.evaluate(() => window.__beagle.dogs());
  if (dogs < 1) throw new Error('hired worker was not a beagle');
  const tip = page.locator('#tip-modal.open #tip-ok');
  if (await tip.count()) await tip.click();

  await page.locator('#bgl-mounds button.ready').first().click();
  await page.waitForFunction(() => window.__beagle.dug() >= 1 && window.__beagle.bones() >= 1);
  await page.waitForFunction(() => {
    const raw = localStorage.getItem('beagle:yard');
    if (!raw) return false;
    try { return JSON.parse(raw).dug >= 1; } catch (e) { return false; }
  });

  await page.evaluate(() => window.__beagle.grant(40));
  const ranked = await page.evaluate(() => window.__beagle.rank());
  if (ranked === 'Pup') throw new Error('grant did not raise the pack rank');
  await page.locator('#bgl-act-shop').click();
  await page.locator('#bgl-shop button[data-buy="bowl"]').click();
  const shop = await page.evaluate(() => window.__beagle.shop());
  if (!shop || shop.bowl !== 1) throw new Error('water bowl did not buy ' + JSON.stringify(shop));
  const bowed = await page.evaluate(() => window.__beagle.workMult());
  if (bowed < 1.029) throw new Error('bowl did not speed the pack (' + bowed + ')');

  await page.locator('#bgl-act-ball').click();
  const zoom = await page.evaluate(() => ({ z: window.__beagle.zoomies(), m: window.__beagle.workMult() }));
  if (zoom.z <= 0) throw new Error('tennis ball did not start zoomies');
  if (zoom.m < 1.3) throw new Error('zoomies multiplier was ' + zoom.m);

  await page.locator('#bgl-act-howl').click();
  const howl = await page.evaluate(() => ({ h: window.__beagle.howl(), m: window.__beagle.workMult() }));
  if (howl.h <= 0) throw new Error('howl did not start');
  if (howl.m < 1.8) throw new Error('howl multiplier was ' + howl.m);

  await page.locator('#bgl-act-pet').click();
  const bond = await page.evaluate(() => window.__beagle.bond());
  if (bond <= 0) throw new Error('belly rub did not raise bond');

  const gate = await page.evaluate(() => window.__beagle.park());
  if (!gate.unlocked) throw new Error('Scout did not open the dog park');
  if (!gate.companions.length || gate.companions[0].stray) throw new Error('hired pack did not show up at the park');
  await page.locator('#bgl-park').click();
  await page.locator('#bgl-alpha-start').click();
  await page.locator('#bgl-park-throw').click();
  const fight = await page.evaluate(() => {
    const step = window.__beagle.companionStep();
    const view = window.__beagle.park();
    return { step, grit: view.grit, line: view.lastLine, running: view.running };
  });
  if (!fight.running || fight.grit >= 100) throw new Error('Duke did not take a hit ' + JSON.stringify(fight));
  if (!fight.line) throw new Error('companion did not act');
  await page.evaluate(() => window.__beagle.routAlpha());
  await page.waitForFunction(() => {
    const view = window.__beagle.park();
    if (!view.patrol || view.wins < 1) return false;
    const raw = localStorage.getItem('beagle:yard');
    if (!raw) return false;
    try { return JSON.parse(raw).patrol === true; } catch (e) { return false; }
  });
  await page.locator('#bgl-park-close').click();
  await page.waitForFunction(() => document.getElementById('bgl-park-overlay').hidden);

  const dug = await page.evaluate(() => {
    for (let i = 0; i < 8; i++) window.__beagle.dig(i);
    return window.__beagle.dug();
  });
  if (dug < 2) throw new Error('digging the yard did not count (' + dug + ')');

  const tags = await page.evaluate(() => window.__beagle.forceBone());
  if (tags < 1) throw new Error('office bone did not spawn');
  const tagCount = await page.locator('.bgl-bone-tag').count();
  if (tagCount < 1) throw new Error('office bone has no marker');

  await page.locator('body > canvas').click({ position: { x: 700, y: 340 } });

  if (await page.locator('#bgl-shop:not([hidden])').count()) {
    await page.locator('#bgl-act-shop').click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(320);
  await page.locator('#bgl-park').click();
  await page.waitForFunction(() => !document.getElementById('bgl-park-overlay').hidden);
  const parkFit = await page.evaluate(() => {
    const fails = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) fails.push('park scrolls sideways');
    const sheet = document.querySelector('.bgl-park-sheet').getBoundingClientRect();
    if (sheet.left < -1 || sheet.top < -1 || sheet.right > innerWidth + 1 || sheet.bottom > innerHeight + 1) {
      fails.push('park sheet leaves the screen');
    }
    if (sheet.height < 200) fails.push('park sheet is ' + Math.round(sheet.height) + 'px tall');
    const buttons = [...document.querySelectorAll('#bgl-park-overlay button')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !el.hidden && !el.closest('[hidden]');
    });
    if (buttons.length < 2) fails.push('park actions missing');
    for (const el of buttons) {
      const r = el.getBoundingClientRect();
      if (r.height < 44 || r.width < 44) fails.push((el.id || 'park button') + ' is ' + Math.round(r.width) + '×' + Math.round(r.height));
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!hit || !el.contains(hit)) fails.push((el.id || 'park button') + ' is covered');
    }
    const duke = document.getElementById('bgl-duke').getBoundingClientRect();
    if (duke.height < 40) fails.push('Duke is not on the hill');
    return fails;
  });
  if (parkFit.length) throw new Error('phone park: ' + parkFit.join('; '));
  await page.locator('#bgl-park-close').click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('#joy-enabled').check();
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 375, height: 667 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => {
      const panel = document.getElementById('left-panel');
      if (panel && panel.classList.contains('open')) panel.classList.remove('open');
      const backdrop = document.getElementById('drawer-backdrop');
      if (backdrop) backdrop.classList.remove('open');
    });
    await page.waitForTimeout(320);
    const problems = await page.evaluate(() => {
      const fails = [];
      const vw = innerWidth;
      const vh = innerHeight;
      if (document.documentElement.scrollWidth > vw + 1) {
        fails.push('page scrolls sideways ' + document.documentElement.scrollWidth + ' > ' + vw);
      }
      const yard = document.getElementById('bgl-yard');
      const yb = yard.getBoundingClientRect();
      if (yb.width < 120 || yb.height < 44) fails.push('yard is ' + Math.round(yb.width) + '×' + Math.round(yb.height));
      if (yb.left < -1 || yb.top < -1 || yb.right > vw + 1 || yb.bottom > vh + 1) {
        fails.push('yard leaves the screen');
      }
      const buttons = [...yard.querySelectorAll('button')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && !el.closest('[hidden]');
      });
      for (const el of buttons) {
        const r = el.getBoundingClientRect();
        if (r.height < 44 || r.width < 36) fails.push(el.id || el.className || 'button' + ' is ' + Math.round(r.width) + '×' + Math.round(r.height));
        if (r.top < -1 || r.left < -1 || r.bottom > vh + 1 || r.right > vw + 1) {
          fails.push((el.id || 'button') + ' leaves the screen');
        }
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const hit = document.elementFromPoint(cx, cy);
        if (!hit || !el.contains(hit)) {
          fails.push((el.id || el.className || 'button') + ' is covered');
        }
      }
      const overlap = (a, b) => {
        const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        return x * y;
      };
      const box = (id) => {
        const el = document.getElementById(id);
        if (!el) return null;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return null;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return null;
        return r;
      };
      for (const id of ['joystick', 'sprint-btn', 'next-action-card']) {
        const other = box(id);
        if (other && overlap(yb, other) > 8) fails.push('yard overlaps ' + id);
      }
      return fails.slice(0, 8);
    });
    if (problems.length) throw new Error(viewport.width + '×' + viewport.height + ': ' + problems.join('; '));
  }
}

// Vite source for the local chat app. It is not a static arcade page and
// it needs its own server plus an API key, so the static smoke suite does
// not load it. A new HTML file that is not listed here fails the run.
const EXCLUDED_HTML = new Set(['agentic-os-chat/client/index.html']);

function listHtml(dir, acc) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) listHtml(full, acc);
    else if (ent.name.endsWith('.html')) acc.push(path.relative(ROOT, full).split(path.sep).join('/'));
  }
  return acc;
}

function assertCoverage() {
  const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const views = [...index.matchAll(/id="view-([^"]+)"/g)].map((m) => m[1]);
  const missingViews = views.filter((id) => !TARGETS.some((t) => t.view === id));
  if (missingViews.length) {
    throw new Error('smoke catalog is missing hub views: ' + missingViews.join(', '));
  }
  const files = listHtml(ROOT, []);
  const covered = new Set(TARGETS.filter((t) => t.file).map((t) => t.file));
  covered.add('index.html');
  const missingFiles = files.filter((f) => !covered.has(f) && !EXCLUDED_HTML.has(f));
  if (missingFiles.length) {
    throw new Error('smoke catalog is missing pages: ' + missingFiles.join(', '));
  }
}

function attach(page, bucket) {
  bucket.http = [];
  page.on('response', (res) => {
    if (res.status() < 400) return;
    bucket.http.push({ status: res.status(), url: res.url() });
  });
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    bucket.push({ kind: 'console', text: msg.text() });
  });
  page.on('pageerror', (err) => {
    bucket.push({ kind: 'pageerror', text: String(err && err.stack || err) });
  });
}

// Chromium's "Failed to load resource" console line often omits the URL,
// so a GitHub 403 looks like a same-origin failure. After the page has
// settled, stamp the matching response URL onto that line. A same-origin
// hit wins, so a real 403 is never excused by a cross-origin one.
function attributeResourceErrors(bucket) {
  const http = bucket.http || [];
  for (const item of bucket) {
    if (item.kind !== 'console') continue;
    if (!/^Failed to load resource:/.test(item.text) || /https?:\/\//.test(item.text)) continue;
    const m = item.text.match(/status of (\d+)/);
    const status = m ? Number(m[1]) : 0;
    const hits = http.filter((h) => h.status === status);
    if (!hits.length) continue;
    const same = hits.filter((h) => {
      try { return new URL(h.url).origin === BASE_ORIGIN; } catch (e) { return true; }
    });
    const hit = (same.length ? same : hits)[ (same.length ? same : hits).length - 1 ];
    item.text = item.text + ' ' + hit.url;
  }
}

const PHONE_BOARDS = [
  ['snake', '#snake-canvas'],
  ['lightcycles', '#cycles-canvas'],
  ['pong', '#pong-canvas'],
  ['stacker', '#stacker-canvas'],
  ['crateescape', '#crate-canvas'],
  ['vectordefense', '#vd-canvas'],
  ['wordcascade', '#wc-canvas'],
  ['memorymatrix', '#mm-canvas'],
  ['maze', '#maze-canvas'],
  ['tetris', '#tetris-canvas'],
  ['2048', '#g2048-canvas'],
  ['breakout', '#breakout-canvas'],
  ['connect4', '#c4-canvas'],
  ['minesweeper', '#mines-canvas'],
  ['asteroids', '#asteroids-canvas'],
  ['life', '#life-canvas'],
  ['inkflip', '#inkflip-canvas'],
  ['gutterlight', '#gutter-canvas'],
];

function phoneTarget(name, viewport) {
  return {
    name,
    path: '/#snake',
    mobile: true,
    viewport,
    check: (page) => assertPhone(page),
  };
}

async function assertPhone(page) {
  const failures = [];
  const openHash = async (hash) => {
    await page.evaluate((h) => { location.hash = h; }, hash);
    await page.waitForFunction((h) => {
      const view = h.startsWith('view-') ? h : null;
      if (view) return document.getElementById(view)?.classList.contains('active');
      return true;
    }, hash.startsWith('#') ? 'view-' + hash.slice(1) : hash);
    await page.waitForTimeout(80);
  };

  for (const [view, sel] of PHONE_BOARDS) {
    await openHash(view);
    await page.waitForFunction((s) => {
      const el = document.querySelector(s);
      return el && el.getBoundingClientRect().width > 40;
    }, sel);
    const box = await page.evaluate((s) => {
      const el = document.querySelector(s);
      const b = el.getBoundingClientRect();
      return {
        w: b.width, h: b.height, top: b.top, left: b.left, right: b.right, bottom: b.bottom,
        touch: getComputedStyle(el).touchAction,
        doc: document.documentElement.scrollWidth,
        vw: innerWidth, vh: innerHeight,
      };
    }, sel);
    if (box.doc > box.vw + 1) failures.push(`${view} scrolls sideways (${box.doc} > ${box.vw})`);
    if (box.touch !== 'none') failures.push(`${view} canvas touch-action is ${box.touch}`);
    if (box.w < 64 || box.h < 64) failures.push(`${view} board is ${Math.round(box.w)}×${Math.round(box.h)}`);
    if (box.left < -1 || box.right > box.vw + 1 || box.top < -1 || box.bottom > box.vh + 1) {
      failures.push(`${view} board leaves the screen (${Math.round(box.left)},${Math.round(box.top)}–${Math.round(box.right)},${Math.round(box.bottom)} in ${box.vw}×${box.vh})`);
    }
  }

  for (const id of ['tetris-touch', 'ast-touch']) {
    const view = id === 'tetris-touch' ? 'tetris' : 'asteroids';
    await openHash(view);
    const pad = await page.evaluate((padId) => {
      const el = document.getElementById(padId);
      const cs = getComputedStyle(el);
      const buttons = [...el.querySelectorAll('button')].map((btn) => {
        const b = btn.getBoundingClientRect();
        return {
          on: b.width > 8 && b.height > 8 && b.left >= -1 && b.top >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1,
          w: b.width,
          h: b.height,
        };
      });
      const need = padId === 'tetris-touch' ? 7 : 5;
      return {
        shown: cs.display !== 'none',
        ok: buttons.length >= need && buttons.every((b) => b.on),
        n: buttons.length,
        minW: buttons.reduce((m, b) => Math.min(m, b.w), 999),
        minH: buttons.reduce((m, b) => Math.min(m, b.h), 999),
      };
    }, id);
    if (!pad.shown || !pad.ok) failures.push(`${view} touch pad is not fully on screen (${pad.n} buttons, shown ${pad.shown})`);
    if (id === 'tetris-touch' && (pad.minW < 43.5 || pad.minH < 43.5)) {
      failures.push(`${view} touch keys are ${Math.round(pad.minW)}×${Math.round(pad.minH)}`);
    }
  }

  await openHash('word5');
  await page.waitForSelector('#word5-kb button.w5-key');
  const w5 = await page.evaluate(() => {
    const kb = document.getElementById('word5-kb');
    const b = kb.getBoundingClientRect();
    const key = kb.querySelector('button.w5-key');
    return {
      fits: b.left >= -1 && b.right <= innerWidth + 1 && b.width > 40,
      touch: getComputedStyle(key).touchAction,
      doc: document.documentElement.scrollWidth <= innerWidth + 1,
    };
  });
  if (!w5.fits || !w5.doc) failures.push('Word Five keyboard does not fit the phone');
  if (w5.touch !== 'manipulation') failures.push(`Word Five keys touch-action is ${w5.touch}`);

  const pages = [
    ['/homeless-village.html', '#three-canvas'],
    ['/hearthvale.html', '#game'],
    ['/drug-lab.html', 'canvas'],
    ['/voxel-garden.html', 'canvas'],
    ['/ageofwar/index.html', '#aow-canvas'],
    ['/tycoon/play.html', 'canvas'],
    ['/agentic-os.html', '#world canvas'],
  ];
  for (const [path, sel] of pages) {
    await page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(400);
    const box = await page.evaluate((selector) => {
      const list = [...document.querySelectorAll(selector)];
      const el = list.sort((a, b) => (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight))[0];
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const world = document.getElementById('world');
      return {
        w: b.width, h: b.height, right: b.right, bottom: b.bottom, left: b.left, top: b.top,
        touch: getComputedStyle(el).touchAction,
        doc: document.documentElement.scrollWidth,
        vw: innerWidth, vh: innerHeight,
        worldW: world ? world.getBoundingClientRect().width : 0,
      };
    }, sel);
    const label = path;
    if (!box) { failures.push(`${label} has no canvas`); continue; }
    if (box.doc > box.vw + 1) failures.push(`${label} scrolls sideways (${Math.round(box.doc)} > ${box.vw})`);
    if (box.touch !== 'none') failures.push(`${label} canvas touch-action is ${box.touch}`);
    if (box.w < 80 || box.h < 80) failures.push(`${label} canvas is ${Math.round(box.w)}×${Math.round(box.h)}`);
    if (box.left < -1 || box.top < -1 || box.right > box.vw + 1 || box.bottom > box.vh + 1) {
      failures.push(`${label} canvas leaves the screen (${Math.round(box.right)}×${Math.round(box.bottom)} in ${box.vw}×${box.vh})`);
    }
    if (path === '/agentic-os.html' && box.w > box.worldW + 2) {
      failures.push(`studio canvas is wider than the island (${Math.round(box.w)} > ${Math.round(box.worldW)})`);
    }
  }

  if (failures.length) throw new Error(failures.slice(0, 8).join('; '));
}

const FIT_SIZES = [
  { label: '390×844', width: 390, height: 844, touch: true },
  { label: '768×1024', width: 768, height: 1024, touch: true },
  { label: '1280×800', width: 1280, height: 800, touch: false },
  { label: '1440×900', width: 1440, height: 900, touch: false },
];

async function assertFlagshipFit(page, fails) {
  const cabinets = [
    { hash: 'crateescape', canvas: '#crate-canvas' },
    { hash: 'gutterlight', canvas: '#gutter-canvas' },
    { hash: 'tetris', canvas: '#tetris-canvas' },
  ];

  for (const size of FIT_SIZES) {
    await page.setViewportSize({ width: size.width, height: size.height });
    const tap = size.touch && size.height >= 640;

    for (const spec of cabinets) {
      await page.goto(BASE + '/#' + spec.hash, { waitUntil: 'load' });
      await page.waitForSelector('#view-' + spec.hash + '.active ' + spec.canvas);
      const problems = await page.evaluate(({ canvas, tap }) => {
        const problems = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('scrolls sideways');
        const board = document.querySelector(canvas).getBoundingClientRect();
        const minH = innerWidth <= 700 ? 180 : innerHeight >= 1000 ? 280 : 160;
        if (board.width < 120 || board.height < minH) problems.push('board is ' + Math.round(board.width) + '×' + Math.round(board.height));
        if (board.left < -1 || board.top < -1 || board.right > innerWidth + 1 || board.bottom > innerHeight + 1) problems.push('board off screen');
        if (getComputedStyle(document.querySelector(canvas)).touchAction !== 'none') problems.push('canvas scrolls with the page');
        const buttons = [...document.querySelectorAll('.view.active .game-controls button, .view.active .game-back-btn')];
        for (const el of buttons) {
          const r = el.getBoundingClientRect();
          if (getComputedStyle(el).display === 'none' || r.width < 2) continue;
          const name = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
          if (!name) problems.push('unnamed control');
          if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) problems.push((name || 'control') + ' off screen');
          if (tap && r.height < 43.5) problems.push((name || 'control') + ' is ' + Math.round(r.height) + 'px tall');
        }
        const next = document.getElementById('tetris-next-canvas');
        if (next && innerWidth <= 700) {
          const r = next.getBoundingClientRect();
          if (r.height > 8 && r.width / r.height > 0.8) problems.push('next queue is squashed');
        }
        return problems;
      }, { canvas: spec.canvas, tap });
      problems.forEach((p) => fails.push(size.label + ' ' + spec.hash + ' ' + p));
    }

    await page.goto(BASE + '/games/ashmarch/index.html', { waitUntil: 'load' });
    await page.waitForSelector('#ash-begin button[type="submit"]');
    const ash = await page.evaluate((tap) => {
      const problems = [];
      if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('scrolls sideways');
      for (const sel of ['.ash-back', '#ash-begin button[type="submit"]', '.book-picker button']) {
        const el = document.querySelector(sel);
        const r = el.getBoundingClientRect();
        const name = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!name) problems.push(sel + ' unnamed');
        if (r.right > innerWidth + 1 || r.left < -1) problems.push(name.slice(0, 24) + ' off screen');
        if (tap && r.height < 43.5) problems.push(name.slice(0, 24) + ' is ' + Math.round(r.height) + 'px tall');
      }
      return problems;
    }, tap);
    ash.forEach((p) => fails.push(size.label + ' ashmarch ' + p));
    await page.locator('#player-name').fill('Nim');
    await page.locator('#motive').fill('To pay a debt');
    await page.locator('#ash-begin button[type="submit"]').click();
    await page.waitForSelector('.play .choice', { timeout: 15000 });
    const ashPlay = await page.evaluate((tap) => {
      const problems = [];
      if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('play scrolls sideways');
      const choice = document.querySelector('.play .choice');
      const r = choice.getBoundingClientRect();
      if (r.width < 44) problems.push('choice is ' + Math.round(r.width) + 'px wide');
      if (tap && r.height < 43.5) problems.push('choice is ' + Math.round(r.height) + 'px tall');
      if (r.right > innerWidth + 1 || r.left < -1) problems.push('choice off screen');
      return problems;
    }, tap);
    ashPlay.forEach((p) => fails.push(size.label + ' ashmarch ' + p));

    await page.goto(BASE + '/hearthvale.html', { waitUntil: 'domcontentloaded' });
    const begin = page.locator('#welcome-close');
    if (await begin.isVisible()) await begin.click();
    await page.waitForSelector('#buildbar .btn');
    const vale = await page.evaluate((tap) => {
      const problems = [];
      if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('scrolls sideways');
      const rect = (sel) => {
        const el = document.querySelector(sel);
        if (!el || getComputedStyle(el).display === 'none') return null;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return null;
        return r;
      };
      const hits = (a, b) => a && b && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      const mini = rect('#minimap');
      const bar = rect('#buildbar');
      const tabs = rect('#buildtabs');
      const goals = rect('#goals');
      if (hits(mini, bar)) problems.push('map covers the build bar');
      if (hits(mini, tabs)) problems.push('map covers the build tabs');
      if (hits(goals, bar)) problems.push('goal covers the build bar');
      if (hits(goals, tabs)) problems.push('goal covers the build tabs');
      const controls = ['.ea-back', '#menu-btn', '#buildtabs .btab', '#buildbar .btn'];
      if (innerWidth <= 1024) controls.push('#touch-pause');
      for (const sel of controls) {
        const el = document.querySelector(sel);
        if (!el) { problems.push(sel + ' missing'); continue; }
        const r = el.getBoundingClientRect();
        const name = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!name) problems.push(sel + ' unnamed');
        if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) problems.push((name || sel) + ' off screen');
        if (tap && (r.height < 43.5 || r.width < 43.5)) problems.push((name || sel) + ' is ' + Math.round(r.width) + '×' + Math.round(r.height));
      }
      const field = rect('#game');
      if (!field || field.width < innerWidth - 2 || field.height < innerHeight - 2) problems.push('valley does not fill the screen');
      return problems;
    }, tap);
    vale.forEach((p) => fails.push(size.label + ' hearthvale ' + p));

    await page.goto(BASE + '/tycoon/play.html', { waitUntil: 'domcontentloaded' });
    const start = page.locator('#welcome-start-btn');
    if (await start.isVisible()) await start.click();
    await page.waitForSelector('#elevator-btn');
    const tycoon = await page.evaluate((tap) => {
      const problems = [];
      if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('scrolls sideways');
      const want = [
        ['.ea-back', ''],
        ['#cash-hud', ''],
        ['#tyc-moments', 'Photo mode'],
        ['#elevator-btn', 'Floors'],
        ['#tp-toggle', ''],
      ];
      if (innerWidth <= 900) want.push(['#sidebar-toggle', 'Toggle sidebar']);
      for (const [sel, label] of want) {
        const el = document.querySelector(sel);
        if (!el) { problems.push(sel + ' missing'); continue; }
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || r.width < 2) { problems.push(sel + ' hidden'); continue; }
        const name = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!name) problems.push(sel + ' unnamed');
        if (label && el.getAttribute('aria-label') !== label) problems.push(sel + ' label is ' + el.getAttribute('aria-label'));
        if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) problems.push((name || sel) + ' off screen');
        if (tap && (r.height < 43.5 || (el.id === 'elevator-btn' || el.id === 'tyc-moments' || el.id === 'sidebar-toggle') && r.width < 43.5)) {
          problems.push((name || sel) + ' is ' + Math.round(r.width) + '×' + Math.round(r.height));
        }
        if (tap && r.height < 43.5) problems.push((name || sel) + ' is ' + Math.round(r.height) + 'px tall');
      }
      const canvas = [...document.querySelectorAll('canvas')].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
      if (!canvas || canvas.clientWidth < innerWidth - 2 || canvas.clientHeight < innerHeight - 2) problems.push('office does not fill the screen');
      return problems;
    }, tap);
    tycoon.forEach((p) => fails.push(size.label + ' tycoon ' + p));
  }
}

async function assertPlayFit(page) {
  const fails = [];

  for (const size of FIT_SIZES) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto(BASE + '/', { waitUntil: 'load' });
    await page.waitForSelector('#view-arcade.active .arcade-card');
    const hub = await page.evaluate(function (touch) {
      const problems = [];
      if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('hub scrolls sideways');
      const check = (sel, minW) => {
        const el = document.querySelector(sel);
        if (!el) { problems.push(sel + ' missing'); return; }
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || r.width < 2 || r.height < 2) {
          problems.push(sel + ' hidden');
          return;
        }
        if (r.height < 43.5 || r.width < minW - 0.5) problems.push(sel + ' is ' + Math.round(r.width) + '×' + Math.round(r.height));
        if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) problems.push(sel + ' off screen');
        const label = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!label) problems.push(sel + ' has no name');
        const hit = document.elementFromPoint(Math.min(innerWidth - 1, r.left + r.width / 2), r.top + r.height / 2);
        if (!hit || (hit !== el && !el.contains(hit))) problems.push(sel + ' covered');
      };
      check('#nav-sfx-toggle', 44);
      check('#studio-menu', 44);
      check('.studio-explore-btn', 44);
      check('.studio-nav-link[data-view="arcade"]', 44);
      if (!touch) check('.studio-nav-link[data-view="halloffame"]', 44);
      return problems;
    }, size.touch);
    hub.forEach((p) => fails.push(size.label + ' ' + p));

    if (size.label === '390×844') {
      const before = await page.locator('#nav-sfx-toggle').getAttribute('aria-pressed');
      await page.locator('#nav-sfx-toggle').click();
      const after = await page.locator('#nav-sfx-toggle').getAttribute('aria-pressed');
      const name = await page.locator('#nav-sfx-toggle').getAttribute('aria-label');
      if (before === after) fails.push('sound button did not toggle');
      if (!/Mute|Unmute/.test(name || '')) fails.push('sound button name was ' + name);
      await page.locator('#studio-menu').click();
      await page.waitForSelector('.hub-chrome.is-menu-open #patch-notes-btn');
      const menu = await page.evaluate(() => {
        const problems = [];
        for (const sel of ['#patch-notes-btn', '#primer-btn', '#nav-theme-toggle']) {
          const el = document.querySelector(sel);
          const r = el.getBoundingClientRect();
          if (r.height < 43.5 || r.width < 43.5) problems.push(sel + ' is ' + Math.round(r.width) + '×' + Math.round(r.height));
          const label = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
          if (!label) problems.push(sel + ' has no name');
        }
        return problems;
      });
      menu.forEach((p) => fails.push('menu ' + p));
      await page.keyboard.press('Escape');
      const closed = await page.evaluate(() => !document.querySelector('.hub-chrome').classList.contains('is-menu-open'));
      if (!closed) fails.push('Escape did not close the studio menu');
    }

    if (size.touch) {
      await page.evaluate(() => { location.hash = 'snake'; });
      await page.waitForSelector('#view-snake.active .game-controls button');
      const snake = await page.evaluate(() => {
        const problems = [];
        const buttons = [...document.querySelectorAll('#view-snake .game-back-btn, #view-snake .game-controls button')];
        for (const el of buttons) {
          const r = el.getBoundingClientRect();
          if (r.height < 43.5) problems.push((el.textContent || 'button').trim() + ' is ' + Math.round(r.height) + 'px tall');
          if (r.right > innerWidth + 1 || r.left < -1) problems.push((el.textContent || 'button').trim() + ' off screen');
        }
        const canvas = document.getElementById('snake-canvas');
        const touch = getComputedStyle(canvas).touchAction;
        if (touch !== 'none') problems.push('canvas touch-action is ' + touch);
        const face = document.getElementById('mines-face');
        return problems.concat(face ? [] : []);
      });
      snake.forEach((p) => fails.push(size.label + ' snake ' + p));

      await page.evaluate(() => { location.hash = 'minesweeper'; });
      await page.waitForSelector('#mines-face');
      const mines = await page.evaluate(() => {
        const el = document.getElementById('mines-face');
        const r = el.getBoundingClientRect();
        const problems = [];
        if ((el.getAttribute('aria-label') || '') !== 'New game') problems.push('face unlabeled');
        if (r.height < 43.5 || r.width < 43.5) problems.push('face is ' + Math.round(r.width) + '×' + Math.round(r.height));
        return problems;
      });
      mines.forEach((p) => fails.push(size.label + ' mines ' + p));
    }
  }

  for (const size of FIT_SIZES) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto(BASE + '/ageofwar/index.html', { waitUntil: 'load' });
    const welcome = page.locator('#aow-welcome-close');
    if (await welcome.count()) {
      try { await welcome.click({ timeout: 8000 }); } catch (e) { /* already dismissed */ }
    }
    await page.waitForSelector('#aow-pause-btn');
    const aow = await page.evaluate(() => {
      const problems = [];
      for (const sel of ['#aow-pause-btn', '#aow-restart-btn', '#aow-settings-btn', 'a.ea-back']) {
        const el = document.querySelector(sel);
        if (!el) { problems.push(sel + ' missing'); continue; }
        const r = el.getBoundingClientRect();
        const wide = sel === '#aow-settings-btn' || sel === 'a.ea-back';
        if (r.height < 43.5 || (wide && r.width < 43.5 && r.height < 43.5)) {
          problems.push(sel + ' is ' + Math.round(r.width) + '×' + Math.round(r.height));
        }
        if (r.height < 43.5 || (sel === '#aow-settings-btn' && r.width < 43.5)) {
          problems.push(sel + ' is ' + Math.round(r.width) + '×' + Math.round(r.height));
        }
        if (r.top < -1 || r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) {
          problems.push(sel + ' off screen');
        }
        const label = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!label) problems.push(sel + ' has no name');
      }
      const slot = document.querySelector('.aow-train-slot');
      if (slot && innerWidth <= 1024 && innerHeight >= 800) {
        const r = slot.getBoundingClientRect();
        if (r.height < 43.5) problems.push('train slot is ' + Math.round(r.height) + 'px');
      }
      return problems;
    });
    aow.forEach((p) => fails.push(size.label + ' aow ' + p));
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE + '/voxel-garden.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#helpClose').click({ timeout: 20000 });
  await page.waitForFunction(() => !document.getElementById('helpOv').classList.contains('open'));
  const vox = await page.evaluate(() => {
    const problems = [];
    for (const id of ['muteBtn', 'musicBtn', 'menuBtn', 'camLeft', 'camRight']) {
      const el = document.getElementById(id);
      if (!el) { problems.push(id + ' missing'); continue; }
      if (!(el.getAttribute('aria-label') || '').trim()) problems.push(id + ' unlabeled');
      const r = el.getBoundingClientRect();
      const shown = getComputedStyle(el).display !== 'none' && r.width > 2 && r.height > 2;
      if (shown && (r.height < 43.5 || r.width < 43.5)) problems.push(id + ' is ' + Math.round(r.width) + '×' + Math.round(r.height));
    }
    return problems;
  });
  vox.forEach((p) => fails.push('voxel ' + p));

  await assertFlagshipFit(page, fails);

  if (fails.length) throw new Error(fails.slice(0, 14).join('; '));
}

async function assertTetrisGutterKeys(page) {
  const fails = [];
  const sizes = [
    { label: '1280×800', width: 1280, height: 800 },
    { label: '1440×900', width: 1440, height: 900 },
    { label: '1920×1080', width: 1920, height: 1080 },
    { label: '744×1133', width: 744, height: 1133 },
    { label: '390×844', width: 390, height: 844 },
  ];

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(BASE + '/#tetris', { waitUntil: 'load' });
  await page.waitForSelector('#view-tetris.active #tetris-canvas');
  await page.click('#view-tetris button.primary');
  await page.keyboard.press(' ');
  const tetrisScore = await page.evaluate(() => document.getElementById('tetris-score').textContent);
  await page.keyboard.press('Escape');
  await page.keyboard.press(' ');
  const tetrisPaused = await page.evaluate(() => ({
    score: document.getElementById('tetris-score').textContent,
    overlay: document.getElementById('tetris-overlay').style.display,
    pause: document.getElementById('tetris-pause').textContent,
  }));
  if (tetrisPaused.overlay !== 'flex' || tetrisPaused.pause !== 'Resume') fails.push('tetris Space left pause');
  if (tetrisPaused.score !== tetrisScore) fails.push('tetris Space restarted a paused run');

  await page.goto(BASE + '/#gutterlight', { waitUntil: 'load' });
  await page.waitForSelector('#view-gutterlight.active #gutter-canvas');
  await page.click('#view-gutterlight button.primary');
  await page.keyboard.press(' ');
  await page.waitForTimeout(40);
  const gutterTotal = await page.evaluate(() => document.getElementById('gutter-total').textContent);
  await page.keyboard.press('Escape');
  await page.keyboard.press(' ');
  const gutterPaused = await page.evaluate(() => ({
    total: document.getElementById('gutter-total').textContent,
    pause: document.getElementById('gutter-pause').textContent,
  }));
  if (gutterPaused.pause !== 'Resume') fails.push('gutterlight Space left pause');
  if (gutterPaused.total !== gutterTotal) fails.push('gutterlight Space restarted a paused round');

  for (const size of sizes) {
    await page.setViewportSize({ width: size.width, height: size.height });
    for (const hash of ['tetris', 'gutterlight']) {
      await page.goto(BASE + '/#' + hash, { waitUntil: 'load' });
      await page.waitForSelector('#view-' + hash + '.active');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (overflow > 1) fails.push(size.label + ' ' + hash + ' scrolls sideways by ' + overflow + 'px');
    }
    await page.goto(BASE + '/#tetris', { waitUntil: 'load' });
    await page.evaluate(() => {
      for (const [id, value] of [['tetris-score', '123456789'], ['tetris-high', '987654321']]) {
        const el = document.getElementById(id);
        el.textContent = value;
        el.style.fontSize = '';
        el.style.letterSpacing = '0';
        let size = parseFloat(getComputedStyle(el).fontSize) || 16;
        while (size > 9 && el.scrollWidth > el.clientWidth + 1) {
          size -= 0.5;
          el.style.fontSize = size + 'px';
        }
      }
    });
    const clipped = await page.evaluate(() => {
      return ['tetris-score', 'tetris-high'].filter((id) => {
        const el = document.getElementById(id);
        return getComputedStyle(el).whiteSpace !== 'nowrap' || el.scrollWidth > el.clientWidth + 1;
      });
    });
    if (clipped.length) fails.push(size.label + ' tetris HUD clipped ' + clipped.join(','));
  }

  if (fails.length) throw new Error(fails.slice(0, 10).join('; '));
}

async function assertFlagshipFiveKeys(page) {
  const fails = [];
  const sizes = [
    { label: '1280×800', width: 1280, height: 800 },
    { label: '1440×900', width: 1440, height: 900 },
    { label: '1920×1080', width: 1920, height: 1080 },
    { label: '744×1133', width: 744, height: 1133 },
    { label: '390×844', width: 390, height: 844 },
  ];

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(BASE + '/#crateescape', { waitUntil: 'load' });
  await page.waitForSelector('#view-crateescape.active #crate-canvas');
  await page.keyboard.press('ArrowRight');
  await page.click('#crate-undo');
  await page.keyboard.press(' ');
  const crateAfterSpace = await page.evaluate(() => document.getElementById('crate-moves-hud').textContent);
  if (crateAfterSpace !== '0') fails.push('crate Space after Undo moved or undid again (' + crateAfterSpace + ')');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.down('r');
  await page.keyboard.up('r');
  const crateRestart = await page.evaluate(() => document.getElementById('crate-moves-hud').textContent);
  if (crateRestart !== '0') fails.push('crate R did not restart');

  await page.goto(BASE + '/ageofwar/index.html', { waitUntil: 'load' });
  await page.waitForSelector('#aow-canvas');
  const welcome = page.locator('#aow-welcome-close');
  if (await welcome.count()) await welcome.click();
  await page.keyboard.press('p');
  await page.keyboard.press(' ');
  const aowPaused = await page.evaluate(() => {
    const btn = document.getElementById('aow-pause-btn');
    const lbl = btn && btn.querySelector('.aow-action-lbl');
    return lbl ? lbl.textContent : '';
  });
  if (aowPaused !== 'Resume') fails.push('age of war Space left pause');

  await page.goto(BASE + '/hearthvale.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#welcome-close');
  await page.keyboard.press(' ');
  await page.locator('#welcome-close').click();
  await page.waitForFunction(() => !document.getElementById('welcome').classList.contains('show'));
  const valeHeld = await page.evaluate(() => document.getElementById('paused').classList.contains('show'));
  if (valeHeld) fails.push('hearthvale Space on welcome froze the town');

  await page.goto(BASE + '/voxel-garden.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#helpClose').click({ timeout: 20000 });
  await page.keyboard.press('Escape');
  const islePaused = await page.evaluate(() => document.getElementById('pauseOv').classList.contains('open'));
  if (!islePaused) fails.push('voxel isle Escape did not pause');
  await page.keyboard.press('Escape');
  const isleResumed = await page.evaluate(() => document.getElementById('pauseOv').classList.contains('open'));
  if (isleResumed) fails.push('voxel isle Escape did not resume');

  for (const size of sizes) {
    await page.setViewportSize({ width: size.width, height: size.height });
    const pages = [
      ['/#crateescape', '#view-crateescape.active'],
      ['/ageofwar/index.html', '#aow-canvas'],
      ['/hearthvale.html', '#game'],
      ['/voxel-garden.html', 'canvas'],
      ['/games/ashmarch/index.html', '#player-name, #ash-transcript'],
    ];
    for (const [path, sel] of pages) {
      await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector(sel, { timeout: 20000 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (overflow > 1) fails.push(size.label + ' ' + path + ' scrolls sideways by ' + overflow + 'px');
    }
    await page.goto(BASE + '/#crateescape', { waitUntil: 'load' });
    await page.waitForSelector('#view-crateescape.active');
    await page.evaluate(() => {
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      set('crate-level', '50');
      set('crate-moves-hud', '99999');
      set('crate-pads', '4/4');
      set('crate-solved', '50');
      const par = document.getElementById('crate-par-stat');
      if (par) par.hidden = false;
      set('crate-par', '99999 moves');
    });
    const crateHud = await page.evaluate(() => {
      const info = document.querySelector('#view-crateescape .game-info');
      const spans = [...document.querySelectorAll('#view-crateescape .game-info span')];
      const overflow = document.documentElement.scrollWidth - innerWidth;
      const wrapped = spans.filter((el) => getComputedStyle(el).whiteSpace !== 'nowrap' || el.scrollHeight > el.clientHeight + 2);
      return { overflow, wrapped: wrapped.map((el) => el.textContent.trim()), infoWrap: info && getComputedStyle(info).flexWrap };
    });
    if (crateHud.overflow > 1) fails.push(size.label + ' crate extreme HUD scrolls sideways');
    if (crateHud.wrapped.length) fails.push(size.label + ' crate HUD wrapped ' + crateHud.wrapped.join(','));
  }

  if (fails.length) throw new Error(fails.slice(0, 12).join('; '));
}

async function hofToastOverlap(page) {
  return page.evaluate(() => {
    const problems = [];
    const hits = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
    const toasts = [...document.querySelectorAll('#ach-toast-stack .ach-toast:not(.ach-toast-out)')];
    if (!toasts.length) return ['toast missing'];
    const rows = [...document.querySelectorAll('#hof-board .hof-row')];
    const bar = document.querySelector('.hub-chrome').getBoundingClientRect();
    for (const toast of toasts) {
      const tr = toast.getBoundingClientRect();
      const label = (toast.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 48);
      if (toast.getAttribute('role') !== 'status' || toast.getAttribute('aria-live') !== 'polite') {
        problems.push(label + ' missing status live region');
      }
      if (tr.width < 8 || tr.height < 8) problems.push(label + ' has no box');
      if (tr.left < 12 || tr.right > innerWidth - 12 || tr.top < 0 || tr.bottom > innerHeight) {
        problems.push(label + ' misses the safe inset');
      }
      if (innerWidth < 768) {
        const mid = (tr.left + tr.right) / 2;
        if (Math.abs(mid - innerWidth / 2) > 28) problems.push(label + ' is not centered');
        if (tr.top < bar.bottom - 1) problems.push(label + ' covers the studio bar');
        if (tr.bottom > innerHeight * 0.5) problems.push(label + ' sits on the middle of the screen');
      }
      for (const row of rows) {
        const rr = row.getBoundingClientRect();
        if (rr.bottom < 0 || rr.top > innerHeight || rr.height < 2) continue;
        if (hits(tr, rr)) {
          const name = (row.querySelector('.hof-name') || {}).textContent || 'row';
          problems.push(label + ' covers ' + name.trim());
        }
      }
    }
    return problems;
  });
}

async function assertHofToasts(page) {
  const sizes = [
    { label: '390×844', width: 390, height: 844, reduced: true, dismiss: 'tap' },
    { label: '1440×900', width: 1440, height: 900, reduced: false, dismiss: 'auto' },
  ];
  for (const size of sizes) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.emulateMedia({ reducedMotion: size.reduced ? 'reduce' : 'no-preference' });
    await page.evaluate(() => {
      localStorage.setItem('snake-high', '100');
      localStorage.removeItem('arcade-coins');
      localStorage.removeItem('arcade-achievements');
    });
    // Same hash does not navigate again. Reload so boot re-reads the score
    // and mints the coin toast the placement check is looking at.
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#view-halloffame.active #hof-board .hof-row');
    await page.waitForFunction(() => {
      const stack = document.getElementById('ach-toast-stack');
      return stack && /\+20 coins from achievements/.test(stack.textContent || '');
    }, null, { timeout: 8000 });
    await page.waitForTimeout(350);
    let problems = await hofToastOverlap(page);
    if (problems.length) throw new Error(size.label + ' ' + problems.join('; '));
    if (size.reduced) {
      const motion = await page.evaluate(() => getComputedStyle(document.querySelector('#coin-toast')).animationName);
      if (motion !== 'none') throw new Error(size.label + ' toast still animates under reduced motion (' + motion + ')');
    }
    await page.locator('#hof-lane-quick').scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    problems = await hofToastOverlap(page);
    if (problems.length) throw new Error(size.label + ' scrolled ' + problems.join('; '));
    const ash = await page.locator('#hof-board .hof-name', { hasText: 'Ashmarch' }).count();
    if (ash !== 1) throw new Error(size.label + ' lost the Ashmarch row');
    if (size.dismiss === 'tap') {
      await page.locator('#coin-toast').click();
      await page.waitForFunction(() => {
        const el = document.getElementById('coin-toast');
        return !el || el.classList.contains('ach-toast-out') || !el.isConnected;
      });
    } else {
      await page.waitForFunction(() => {
        const el = document.getElementById('coin-toast');
        return !el || el.classList.contains('ach-toast-out') || !el.isConnected;
      }, null, { timeout: 5000 });
    }
  }
}

/* Flagship games: phone and iPad keep a 44px primary target,
   nothing scrolls sideways, and the control under the cursor is the
   control itself. Age of War's Duel used to sit under The Line on
   an iPad, and the phone orders were 43px wide. The Quick games
   (Ashmarch, Gutterlight, Crate Escape, Tetris) take the same check
   at 390×844 and 768×1024. */
async function assertFlagshipHud(page) {
  const fails = [];
  const sizes = [
    { label: '390×844', width: 390, height: 844, touch: true },
    { label: '768×1024', width: 768, height: 1024, touch: true },
    { label: '1280×800', width: 1280, height: 800, touch: false },
    { label: '1440×900', width: 1440, height: 900, touch: false },
  ];

  const problems = (extra) => page.evaluate((opts) => {
    const out = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) {
      out.push('scrolls sideways ' + document.documentElement.scrollWidth + '>' + innerWidth);
    }
    const check = (el, name, needTap) => {
      if (!el) { out.push(name + ' missing'); return; }
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const shown = cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 2 && r.height > 2;
      if (!shown) {
        if (needTap) out.push(name + ' hidden');
        return;
      }
      if (needTap && (r.width < 43.5 || r.height < 43.5)) {
        out.push(name + ' is ' + Math.round(r.width) + '×' + Math.round(r.height));
      }
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) {
        out.push(name + ' off screen');
      }
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, innerHeight - r.top - 1));
      if (!hit || (hit !== el && !el.contains(hit) && !hit.contains(el))) out.push(name + ' covered');
    };
    for (const sel of opts.selectors) {
      const list = (opts.all || sel === '.aow-action' || sel === '.ai-speaker' || sel === '#buildbar .btn')
        ? [...document.querySelectorAll(sel)]
        : [document.querySelector(sel)];
      if (!list.length) out.push(sel + ' missing');
      let shownActions = 0;
      list.forEach((el, i) => {
        const name = sel + (list.length > 1 ? '[' + (el.id || i) + ']' : '');
        if (sel === '.ai-speaker') {
          if (!el || el.hidden) { out.push('speaker hidden'); return; }
        }
        if (sel === '.aow-action') {
          if (!el) return;
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          const shown = cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 2 && r.height > 2;
          if (!shown) return;
          shownActions += 1;
        }
        check(el, name, opts.touch);
      });
      if (sel === '.ai-speaker' && opts.touch && list.filter((el) => el && !el.hidden).length < 3) out.push('speakers missing');
      if (sel === '.aow-action' && shownActions < 8) out.push('actions shown ' + shownActions);
    }
    if (opts.build) {
      document.querySelectorAll('#buildbar .btn').forEach((el) => {
        if (el.scrollWidth > el.clientWidth + 1) out.push('build button overflows');
      });
    }
    if (opts.min) {
      Object.keys(opts.min).forEach((sel) => {
        const shown = [...document.querySelectorAll(sel)].filter((el) => {
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 2 && r.height > 2
            && r.top >= -1 && r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
        }).length;
        if (shown < opts.min[sel]) out.push(sel + ' shown ' + shown);
      });
    }
    return out;
  }, extra);

  const dismiss = async (sel) => {
    const loc = page.locator(sel);
    if (await loc.count() && await loc.first().isVisible().catch(() => false)) {
      await loc.first().click({ timeout: 5000 }).catch(() => {});
    }
  };

  for (const size of sizes) {
    await page.setViewportSize({ width: size.width, height: size.height });

    await page.goto(BASE + '/ageofwar/index.html', { waitUntil: 'load' });
    await dismiss('#aow-welcome-close');
    await dismiss('#aow-coach-dismiss');
    await page.waitForSelector('#aow-duel-btn');
    if (size.touch) {
      try {
        await page.waitForFunction(() => document.querySelectorAll('.ai-speaker:not([hidden])').length >= 3, null, { timeout: 8000 });
      } catch (e) {
        throw new Error(size.label + ' age of war speakers did not appear');
      }
    }
    const aow = await problems({
      touch: size.touch,
      selectors: size.touch
        ? ['#aow-duel-btn', '#aow-pause-btn', '#aow-settings-btn', 'a.ea-back', '.aow-action', '.ai-speaker']
        : ['#aow-duel-btn', '#aow-pause-btn', '#aow-settings-btn', 'a.ea-back', '.aow-action'],
    });
    aow.forEach((p) => fails.push(size.label + ' age of war ' + p));

    await page.goto(BASE + '/hearthvale.html', { waitUntil: 'load' });
    await dismiss('#welcome-close');
    await page.waitForSelector('#buildbar .btn');
    const hv = await problems({
      touch: size.touch,
      build: true,
      selectors: size.touch ? ['#menu-btn', '#touch-pause', 'a.ea-back', '#buildbar .btn'] : ['#menu-btn', 'a.ea-back', '#buildbar .btn'],
    });
    hv.forEach((p) => fails.push(size.label + ' hearthvale ' + p));

    await page.goto(BASE + '/voxel-garden.html', { waitUntil: 'domcontentloaded' });
    await dismiss('#helpClose');
    await page.waitForSelector('#muteBtn');
    const voxSels = ['#muteBtn', '#musicBtn', '#menuBtn', 'a.ea-back'];
    if (size.touch && size.width <= 900) voxSels.push('#camLeft', '#camRight');
    const vox = await problems({ touch: size.touch, selectors: voxSels });
    vox.forEach((p) => fails.push(size.label + ' voxel isle ' + p));

    await page.evaluate(() => {
      try {
        Object.keys(localStorage).forEach((k) => {
          if (k.indexOf('tycoon:') === 0 || k === 'startup-tycoon-v7' || k === 'welcomeSeen-v1') {
            localStorage.removeItem(k);
          }
        });
      } catch (e) { /* private mode */ }
    });
    await page.goto(BASE + '/tycoon/play.html', { waitUntil: 'load' });
    await page.locator('#welcome-start-btn').waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
    const welcome = page.locator('#welcome-start-btn');
    if (await welcome.count() && await welcome.first().isVisible().catch(() => false)) {
      await welcome.first().click({ timeout: 15000 });
    }
    await page.waitForSelector('#elevator-btn');
    if (size.touch) {
      try {
        await page.waitForFunction(() => document.getElementById('left-panel').classList.contains('open'), null, { timeout: 8000 });
      } catch (e) {
        throw new Error(size.label + ' startup tycoon drawer did not open');
      }
    }
    const tyc = await problems({
      touch: size.touch,
      selectors: size.touch
        ? ['#elevator-btn', '#sidebar-toggle', '#cash-hud', '#tp-toggle', '#tyc-moments', 'a.ea-back']
        : ['#elevator-btn', '#cash-hud', '#tp-toggle', 'a.ea-back'],
    });
    tyc.forEach((p) => fails.push(size.label + ' startup tycoon ' + p));

    if (size.touch) {
      const cabinets = [
        {
          hash: 'crateescape',
          selectors: ['#view-crateescape .game-back-btn', '#view-crateescape .game-controls button'],
          min: { '#view-crateescape .game-controls button': 4 },
        },
        {
          hash: 'gutterlight',
          selectors: ['#view-gutterlight .game-back-btn', '#view-gutterlight .game-controls button'],
          min: { '#view-gutterlight .game-controls button': 3 },
        },
        {
          hash: 'tetris',
          selectors: ['#view-tetris .game-back-btn', '#view-tetris .tetris-touch button', '#view-tetris .game-controls button'],
          min: { '#view-tetris .tetris-touch button': 7, '#view-tetris .game-controls button': 2 },
        },
      ];
      for (const spec of cabinets) {
        await page.goto(BASE + '/#' + spec.hash, { waitUntil: 'load' });
        await page.waitForSelector('#view-' + spec.hash + '.active .game-back-btn');
        const found = await problems({ touch: true, all: true, selectors: spec.selectors, min: spec.min });
        found.forEach((p) => fails.push(size.label + ' ' + spec.hash + ' ' + p));
      }

      await page.goto(BASE + '/games/ashmarch/index.html', { waitUntil: 'load' });
      await page.waitForSelector('#ash-begin button[type="submit"]');
      // A saved road puts Continue above the form, so the begin button
      // starts below the fold. It has to come on screen and stay hittable.
      await page.locator('.ash-back').scrollIntoViewIfNeeded();
      const ashBack = await problems({ touch: true, all: true, selectors: ['.ash-back'] });
      ashBack.forEach((p) => fails.push(size.label + ' ashmarch ' + p));
      await page.locator('.book-picker button').first().scrollIntoViewIfNeeded();
      const ashBooks = await problems({
        touch: true,
        all: true,
        selectors: ['.book-picker button'],
        min: { '.book-picker button': 2 },
      });
      ashBooks.forEach((p) => fails.push(size.label + ' ashmarch ' + p));
      await page.locator('#ash-begin button[type="submit"]').scrollIntoViewIfNeeded();
      const ashBegin = await problems({
        touch: true,
        all: true,
        selectors: ['#ash-begin button[type="submit"]'],
      });
      ashBegin.forEach((p) => fails.push(size.label + ' ashmarch ' + p));
      await page.locator('#player-name').fill('Nim');
      await page.locator('#motive').fill('To pay a debt');
      await page.locator('#ash-begin button[type="submit"]').click();
      await page.waitForSelector('.suggestions .choice');
      const ashPlay = await problems({
        touch: true,
        all: true,
        selectors: ['.ash-back', '.suggestions .choice', '#action', '#ash-act .composer-row button'],
        min: { '.suggestions .choice': 1, '#ash-act .composer-row button': 3 },
      });
      ashPlay.forEach((p) => fails.push(size.label + ' ashmarch ' + p));
    }
  }

  if (fails.length) throw new Error(fails.slice(0, 12).join('; '));
}

async function runTarget(browser, target) {
  const context = await browser.newContext({
    viewport: target.viewport || { width: 1280, height: 800 },
    deviceScaleFactor: target.mobile ? 2 : 1,
    isMobile: !!target.mobile,
    hasTouch: !!target.mobile,
  });
  await context.addInitScript(PAINT_JS);
  const page = await context.newPage();
  // Score posts stay inside this process. A smoke run pointed at production
  // still answers the POST locally and never writes the shared board.
  await page.route('**/api/tycoon-leaderboard', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    let host = '';
    try { host = new URL(route.request().url()).host; } catch (e) { host = ''; }
    const local = new URL(BASE).host;
    if (host && host !== local) {
      throw new Error('smoke tried to post a leaderboard score off the local server: ' + host);
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, dry: true }),
    });
  });
  const bucket = [];
  attach(page, bucket);
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  let failure = null;
  try {
    await page.goto(BASE + target.path, { waitUntil: 'load', timeout: 45000 });
    await target.check(page);
  } catch (e) {
    failure = String(e && e.message || e).split('\n')[0];
  }
  attributeResourceErrors(bucket);
  const product = bucket.filter((i) => !isEnvironmental(i.text));
  const env = bucket.filter((i) => isEnvironmental(i.text));
  await context.close();
  return { name: target.name, path: target.path, failure, product, env };
}

(async () => {
  try {
    assertCoverage();
  } catch (e) {
    console.error(String(e.message || e));
    process.exit(1);
  }

  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  });

  const only = process.env.SMOKE_ONLY;
  const list = only ? TARGETS.filter((t) => t.name === only) : TARGETS;
  if (only && !list.length) {
    console.error('no smoke target named ' + only);
    process.exit(1);
  }

  const results = [];
  for (const target of list) {
    process.stdout.write(`… ${target.name}\n`);
    results.push(await runTarget(browser, target));
  }
  await browser.close();

  let failed = 0;
  let envCount = 0;
  for (const r of results) {
    envCount += r.env.length;
    const bad = r.failure || r.product.length;
    if (!bad) {
      const extra = r.env.length ? ` (${r.env.length} environmental)` : '';
      console.log(`OK    ${r.name}${extra}`);
      continue;
    }
    failed++;
    console.log(`FAIL  ${r.name}  ${r.path}`);
    if (r.failure) console.log(`        ${r.failure}`);
    for (const i of r.product.slice(0, 8)) {
      console.log(`        [${i.kind}] ${i.text.slice(0, 400)}`);
    }
    if (r.product.length > 8) console.log(`        … ${r.product.length - 8} more`);
  }
  if (envCount) console.log(`\n${envCount} environmental console line(s) ignored`);
  console.log(`\n${results.length - failed}/${results.length} smoke targets passed`);
  if (failed) {
    console.log('FAILED: ' + results.filter((r) => r.failure || r.product.length).map((r) => r.name).join(', '));
    process.exit(1);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
