const { createPlayTracker, gameId, deviceClass, playPayload, postPlays, allowSend } = require('../js/play-track.js');
const assert = require('node:assert/strict');
const test = require('node:test');

function harness(width) {
  let t = 0;
  let hidden = false;
  const tracker = createPlayTracker({
    now: () => t,
    hidden: () => hidden,
    width: () => width,
    site: 'eureka',
  });
  return {
    tracker,
    at: (ms) => { t = ms; },
    hide: () => { hidden = true; tracker.noteVisibility(); },
    show: () => { hidden = false; tracker.noteVisibility(); },
  };
}

test('a session counts visible time and skips a hidden tab', () => {
  const h = harness(390);
  h.tracker.start('tetris');
  h.at(5000);
  h.hide();
  h.at(14000);
  h.show();
  h.at(15000);
  h.tracker.stop();
  const row = h.tracker.snapshot()[0];
  assert.equal(row.game, 'tetris');
  assert.equal(row.site, 'eureka');
  assert.equal(row.deviceClass, 'phone');
  assert.equal(row.activeMs, 6000);
  assert.match(row.deviceId, /^[0-9a-f-]{36}$/i);
  assert.match(row.sessionId, /^[0-9a-f-]{36}$/i);
  assert.equal(row.startedAt, new Date(0).toISOString());
});

test('the anonymous device id stays on this browser and is not personal', () => {
  const storage = {
    mem: {},
    getItem(k) { return this.mem[k] || null; },
    setItem(k, v) { this.mem[k] = String(v); },
  };
  const a = createPlayTracker({ storage, width: () => 1440 });
  const b = createPlayTracker({ storage, width: () => 800 });
  assert.equal(a.deviceId(), b.deviceId());
  assert.doesNotMatch(a.deviceId(), /@|name|email/i);
  assert.equal(deviceClass(390), 'phone');
  assert.equal(deviceClass(768), 'laptop');
  assert.equal(deviceClass(1024), 'laptop');
  assert.equal(deviceClass(1024, { touch: true }), 'tablet');
  assert.equal(deviceClass(1280), 'laptop');
  assert.equal(deviceClass(1440), 'laptop');
  assert.equal(deviceClass(1680), 'laptop');
  assert.equal(deviceClass(1920), 'desktop');
  assert.equal(deviceClass(1440, { touch: true, screenWidth: 1440 }), 'desktop');
  assert.equal(deviceClass(0), 'unknown');
});

test('a visit keeps one event id and the store field names', () => {
  const h = harness(1280);
  h.tracker.start('tetris');
  h.at(2500);
  h.tracker.noteVisibility();
  const row = h.tracker.snapshot()[0];
  const again = playPayload(row);
  const first = playPayload(row);
  assert.equal(first.site, 'eureka');
  assert.equal(first.gameId, 'tetris');
  assert.equal(first.startedAt, 0);
  assert.equal(first.durationMs, 2500);
  assert.equal(first.deviceClass, 'laptop');
  assert.equal(first.deviceId, row.deviceId);
  assert.equal(first.eventId, row.sessionId);
  assert.equal(again.eventId, first.eventId);
});

test('the buffer holds records until a send function accepts them', () => {
  const h = harness(1280);
  h.tracker.start('tycoon');
  h.at(2000);
  h.tracker.stop();
  assert.equal(h.tracker.snapshot().length, 1);
  let sent = null;
  h.tracker.setSend((rows) => { sent = rows; return false; });
  assert.equal(h.tracker.snapshot().length, 1);
  h.tracker.setSend((rows) => { sent = rows; return true; });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].game, 'tycoon');
  assert.equal(sent[0].site, 'eureka');
  assert.equal(h.tracker.snapshot().length, 0);
});

test('a short visit is not posted, and a blocked send stays quiet', async () => {
  const h = harness(1280);
  let calls = 0;
  h.tracker.setSend((rows) => { calls += 1; return true; });
  h.tracker.start('snake');
  h.at(200);
  h.tracker.flush();
  assert.equal(calls, 0);
  assert.equal(h.tracker.snapshot().length, 1);
  h.tracker.stop();
  assert.equal(calls, 0);
  assert.equal(h.tracker.snapshot().length, 0);

  const row = {
    game: 'tetris',
    sessionId: 'e825b245-7f0a-4d9d-b1ad-c76e75b93ec3',
    deviceId: 'bb319f67-56a9-4cd0-b030-b2a6dc1b18bb',
    deviceClass: 'laptop',
    activeMs: 499,
    startedAt: new Date().toISOString(),
  };
  let fetches = 0;
  globalThis.fetch = () => { fetches += 1; return Promise.reject(new Error('blocked')); };
  assert.equal(await postPlays([row]), false);
  assert.equal(fetches, 0);
  row.activeMs = 800;
  assert.equal(await postPlays([row]), false);
  assert.equal(fetches, 1);
  globalThis.fetch = () => { throw new Error('csp'); };
  assert.equal(await postPlays([row]), false);
  globalThis.fetch = () => Promise.resolve({ ok: false });
  assert.equal(await postPlays([row]), false);
  delete globalThis.fetch;
});

test('only the production host sends, and an automated browser does not', async () => {
  const row = {
    game: 'tetris',
    sessionId: 'e825b245-7f0a-4d9d-b1ad-c76e75b93ec3',
    deviceId: 'bb319f67-56a9-4cd0-b030-b2a6dc1b18bb',
    deviceClass: 'laptop',
    activeMs: 800,
    startedAt: new Date().toISOString(),
  };
  let fetches = 0;
  globalThis.fetch = () => { fetches += 1; return Promise.resolve({ ok: true }); };
  const navDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  function setNav(webdriver) {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      enumerable: true,
      get() { return { webdriver }; },
    });
  }
  const hosts = ['localhost', '127.0.0.1', 'potential-eureka-git-preview.vercel.app'];
  for (const hostname of hosts) {
    globalThis.location = { hostname };
    setNav(false);
    assert.equal(allowSend(), false);
    assert.equal(await postPlays([row]), false);
  }
  globalThis.location = { hostname: 'potential-eureka-gilt.vercel.app' };
  setNav(true);
  assert.equal(allowSend(), false);
  assert.equal(await postPlays([row]), false);
  setNav(false);
  assert.equal(allowSend(), true);
  assert.equal(await postPlays([row]), true);
  assert.equal(fetches, 1);
  delete globalThis.location;
  Object.defineProperty(globalThis, 'navigator', navDesc);
  delete globalThis.fetch;
});

test('a heartbeat updates the same visit instead of starting another', () => {
  const h = harness(1440);
  const sent = [];
  h.tracker.setSend((rows) => {
    sent.push(rows.map((row) => ({ id: row.sessionId, ms: row.activeMs, klass: row.deviceClass })));
    return true;
  });
  h.tracker.start('tycoon');
  h.at(200);
  h.tracker.pulse();
  assert.equal(sent.length, 0);
  h.at(1200);
  h.tracker.pulse();
  h.at(50000);
  h.tracker.pulse();
  assert.equal(sent.length, 2);
  assert.equal(sent[0][0].id, sent[1][0].id);
  assert.equal(sent[0][0].ms, 1200);
  assert.equal(sent[1][0].ms, 50000);
  assert.equal(sent[0][0].klass, 'laptop');
  assert.equal(h.tracker.snapshot().filter((row) => row.sessionId === sent[0][0].id).length, 0);
});

test('a 1440 screen is sent as a laptop with its size', () => {
  const tracker = createPlayTracker({
    width: () => 1200,
    screen: () => ({ width: 1440, height: 900 }),
    touch: () => false,
    now: () => 0,
  });
  tracker.start('tycoon');
  const row = tracker.snapshot()[0];
  const payload = playPayload(row);
  assert.equal(row.deviceClass, 'laptop');
  assert.equal(payload.deviceClass, 'laptop');
  assert.equal(payload.screenWidth, 1440);
  assert.equal(payload.screenHeight, 900);
});

test('the hub and Grow Op are not play sessions', () => {
  assert.equal(gameId('/', ''), null);
  assert.equal(gameId('/', '#arcade'), null);
  assert.equal(gameId('/index.html', '#halloffame'), null);
  assert.equal(gameId('/', '#tetris'), 'tetris');
  assert.equal(gameId('/', '#gutterlight'), 'gutterlight');
  assert.equal(gameId('/tycoon/play.html', ''), 'tycoon');
  assert.equal(gameId('/voxel-garden.html', ''), 'voxel');
  assert.equal(gameId('/games/ashmarch/', ''), 'ashmarch');
  assert.equal(gameId('/games/pm-date/', ''), 'pmdate');
  assert.equal(gameId('/games/pm-date/index.html', ''), 'pmdate');
  assert.equal(gameId('/games/grow-op/', ''), null);
  assert.equal(gameId('/drug-lab.html', ''), null);
});
