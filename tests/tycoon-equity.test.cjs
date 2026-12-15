const assert = require('node:assert/strict');
const test = require('node:test');
const equity = require('../tycoon/equity');

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' vs ' + expected);
}

function memory() {
  const data = new Map();
  return {
    getItem(k) { return data.has(k) ? data.get(k) : null; },
    setItem(k, v) { data.set(k, String(v)); },
    removeItem(k) { data.delete(k); },
    keys() { return Array.from(data.keys()); }
  };
}

test('seed, series A, and series B dilute only the stake the founder still holds', () => {
  near(equity.ownershipAfter(0), 1);
  near(equity.ownershipAfter(1), 0.95);
  near(equity.ownershipAfter(2), 0.855);
  near(equity.ownershipAfter(3), 0.684);
  near(equity.ownershipAfter(4), 0.5814);
  assert.equal(equity.ROUNDS[1].label, 'Seed');
  assert.equal(equity.ROUNDS[1].sold, 0.10);
  assert.equal(equity.ROUNDS[2].sold, 0.20);
  assert.equal(equity.ROUNDS[3].sold, 0.15);
  const seed = equity.priceRound(0.95, 0, 4000, 500, 0.10);
  near(seed.ownBefore, 0.95);
  near(seed.ownAfter, 0.855);
  near(seed.given, 0.095);
  assert.equal(seed.post, 4500);
  assert.equal(seed.down, false);
  assert.equal(seed.morale, 0);
});

test('a round priced under the last post-money is a down round and hits morale', () => {
  const down = equity.priceRound(0.855, 4500, 3000, 2500, 0.20);
  assert.equal(down.down, true);
  assert.equal(down.morale, equity.DOWN_MORALE);
  assert.equal(down.pre, 3000);
  assert.equal(down.post, 5500);
  near(down.ownAfter, 0.684);
  const up = equity.priceRound(0.684, 5500, 5500, 10000, 0.15);
  assert.equal(up.down, false);
  assert.equal(up.morale, 0);
  const first = equity.priceRound(1, 0, 100, 100, 0.05);
  assert.equal(first.down, false);
});

test('recording rounds keeps ownership, and a reload does not forget a down round', () => {
  const store = memory();
  store.setItem('startup-tycoon-v7', '{"cash":1}');
  const preseed = equity.record(store, { index: 1, amount: 100, preMoney: 800 });
  assert.equal(preseed.priced.down, false);
  near(preseed.state.own, 0.95);
  const seed = equity.record(store, { index: 2, amount: 500, preMoney: 700 });
  assert.equal(seed.priced.down, true);
  assert.equal(seed.morale, -12);
  near(seed.state.own, 0.855);
  const again = equity.hydrate(store, 2);
  assert.equal(again.downs, 1);
  assert.equal(again.lastPost, 1200);
  assert.equal(store.getItem('startup-tycoon-v7'), '{"cash":1}');
  equity.clearStore(store);
  assert.equal(store.getItem(equity.KEY), null);
  assert.equal(store.getItem('startup-tycoon-v7'), '{"cash":1}');
  const inferred = equity.hydrate(store, 2);
  near(inferred.own, 0.855);
  assert.equal(inferred.lastPost, 0);
  assert.equal(inferred.downs, 0);
});

test('the funding panel states the next slice in plain percents', () => {
  assert.equal(equity.pct(1), '100%');
  assert.equal(equity.pct(0.855), '85.5%');
  assert.equal(equity.pct(equity.ownershipAfter(4)), '58.1%');
  const text = equity.readout({ own: 0.95, downs: 0, index: 1, lastPost: 0 }, 1);
  assert.match(text, /You own 95%/);
  assert.match(text, /Seed sells 10%/);
  assert.match(text, /keep 85\.5%/);
  const down = equity.readout({ own: 0.855, downs: 1, index: 2, lastPost: 1200 }, 2);
  assert.match(down, /down round already hit morale/);
});
