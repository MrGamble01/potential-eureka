const assert = require('node:assert/strict');
const test = require('node:test');
const desk = require('../tycoon/desk-events.js');

const T0 = 1_700_000_000_000;

function clock(start) {
  let t = start;
  return {
    now: function () { return t; },
    set: function (n) { t = n; },
  };
}

test('each desk choice has a cash and morale effect', () => {
  const rollback = desk.effect('outage', 'rollback');
  const morning = desk.effect('outage', 'morning');
  assert.equal(rollback.cash, -150);
  assert.equal(rollback.morale, -3);
  assert.equal(morning.cash, -80);
  assert.equal(morning.morale, -8);

  const match = desk.effect('poach', 'match');
  const wave = desk.effect('poach', 'wave');
  assert.equal(match.cash, -250);
  assert.equal(match.morale, 3);
  assert.equal(match.slow, 1);
  assert.equal(wave.cash, 0);
  assert.equal(wave.morale, -8);
  assert.equal(wave.slow, 0.7);
  assert.equal(wave.slowSec, 45);

  const blog = desk.effect('clone', 'blog');
  const rename = desk.effect('clone', 'rename');
  assert.equal(blog.cash, 120);
  assert.equal(blog.morale, -2);
  assert.equal(rename.cash, -40);
  assert.equal(rename.morale, 2);

  const ride = desk.effect('hn', 'ride');
  const reply = desk.effect('hn', 'reply');
  assert.equal(ride.cash, 400);
  assert.equal(ride.morale, 6);
  assert.equal(reply.cash, 700);
  assert.equal(reply.morale, -4);

  assert.equal(desk.effect('outage', 'nope'), null);
  assert.equal(desk.effect('missing', 'rollback'), null);
});

test('a choice that costs more than the treasury is refused', () => {
  const rollback = desk.effect('outage', 'rollback');
  assert.equal(desk.canPay(149, rollback), false);
  assert.equal(desk.canPay(150, rollback), true);
  assert.equal(desk.canPay(0, desk.effect('hn', 'ride')), true);
  assert.equal(desk.canPay(0, desk.effect('poach', 'wave')), true);
});

test('a poach card stays off the desk until someone is hired', () => {
  const seen = new Set();
  for (let i = 0; i < 40; i++) seen.add(desk.pick(function () { return i / 40; }, 0).id);
  assert.equal(seen.has('poach'), false);
  assert.equal(seen.has('outage'), true);
  assert.equal(seen.has('clone'), true);
  assert.equal(seen.has('hn'), true);
  assert.equal(desk.pick(function () { return 0.99; }, 3).id, 'hn');
});

test('the first card waits two minutes and the next waits at least three', () => {
  const c = clock(T0);
  const run = desk.createRun({ now: c.now, rng: function () { return 0; }, nextAt: T0 + desk.FIRST_MS });
  assert.equal(run.tick({ engineers: 2, busy: false }), null);
  c.set(T0 + desk.FIRST_MS - 1);
  assert.equal(run.tick({ engineers: 2, busy: false }), null);
  c.set(T0 + desk.FIRST_MS);
  const ev = run.tick({ engineers: 2, busy: false });
  assert.equal(ev.id, 'outage');
  assert.equal(run.tick({ engineers: 2, busy: false }), null);
  const fx = run.take('rollback');
  assert.equal(fx.cash, -150);
  assert.equal(run.current(), null);
  assert.ok(run.nextAt() >= T0 + desk.FIRST_MS + desk.GAP_MIN);
  assert.ok(run.nextAt() <= T0 + desk.FIRST_MS + desk.GAP_MAX);
  c.set(run.nextAt() - 1);
  assert.equal(run.tick({ engineers: 2, busy: false }), null);
});

test('a busy office postpones the card instead of stacking one', () => {
  const c = clock(T0);
  const run = desk.createRun({ now: c.now, rng: function () { return 0; }, nextAt: T0 });
  assert.equal(run.tick({ engineers: 1, busy: true }), null);
  assert.equal(run.nextAt(), T0 + 20000);
  c.set(T0 + 20000);
  assert.equal(run.tick({ engineers: 1, busy: false }).id, 'outage');
});

test('an open office event marks itself as the dialog on screen', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'tycoon/desk-events.js'), 'utf8');
  assert.match(src, /rootEl\.classList\.add\('open'\)/);
  assert.match(src, /aria-modal', 'true'/);
});

test('the cooldown sidecar never writes the game save', () => {
  const mem = new Map();
  const store = {
    getItem: function (k) { return mem.has(k) ? mem.get(k) : null; },
    setItem: function (k, v) { mem.set(k, String(v)); },
    removeItem: function (k) { mem.delete(k); },
  };
  store.setItem('startup-tycoon-v7', '{"cash":400}');
  assert.equal(desk.readNext(store, T0), T0 + desk.FIRST_MS);
  store.setItem(desk.KEY, JSON.stringify({ nextAt: T0 + 5000 }));
  assert.equal(desk.readNext(store, T0), T0 + 5000);
  store.setItem(desk.KEY, 'not-json');
  assert.equal(desk.readNext(store, T0), T0 + desk.FIRST_MS);
  assert.equal(store.getItem('startup-tycoon-v7'), '{"cash":400}');
});
