const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const root = join(__dirname, '..');
const src = readFileSync(join(root, 'tycoon/techdebt.js'), 'utf8');
const sandbox = {};
vm.runInContext(src, vm.createContext(sandbox), { filename: 'tycoon/techdebt.js' });
const Debt = sandbox.TycoonTechDebt;
const play = readFileSync(join(root, 'tycoon/play.html'), 'utf8');
const sw = readFileSync(join(root, 'sw.js'), 'utf8');

function blank(seen) {
  return { v: 1, debt: 0, paying: false, penalty: 0, seen: seen, window: [] };
}

function advance(state, seconds, ctx) {
  let s = state;
  let last = { state: s, gained: 0, hit: null, cleared: false };
  for (let i = 0; i < seconds; i++) {
    last = Debt.tick(s, 1, ctx);
    s = last.state;
  }
  return last;
}

test('ship, rush, paydown, and outage constants', () => {
  assert.equal(Debt.SHIP_DEBT, 1.6);
  assert.equal(Debt.RUSH_EXTRA, 0.9);
  assert.equal(Debt.RUSH_AT, 4);
  assert.equal(Debt.RUSH_WINDOW, 20);
  assert.equal(Debt.PAY_PER_ENG, 0.45);
  assert.equal(Debt.PAY_WORK, 0.55);
  assert.equal(Debt.OUTAGE_FLOOR, 30);
  assert.equal(Debt.OUTAGE_AT_MAX, 0.02);
  assert.equal(Debt.USER_FRAC, 0.12);
  assert.equal(Debt.CASH_FRAC, 0.08);
  assert.equal(Debt.DEAL_HIT, 0.7);
  assert.equal(Debt.OUTAGE_SECS, 18);
  assert.equal(Debt.QUIP, 'the TODO comments unionized');
});

test('old ships are not billed, and a rush of four adds extra debt', () => {
  const first = Debt.tick(Debt.fresh(), 1, { ships: 40 });
  assert.equal(first.gained, 0);
  assert.equal(first.state.debt, 0);
  assert.equal(first.state.seen, 40);
  const one = Debt.tick(first.state, 1, { ships: 41 });
  assert.equal(one.gained, 1.6);
  assert.equal(one.state.debt, 1.6);
  assert.equal(one.state.window.length, 1);
  const burst = Debt.tick(blank(0), 1, { ships: 4 });
  assert.equal(burst.gained, 10);
  assert.equal(burst.state.debt, 10);
  const paced = advance(blank(0), 1, { ships: 1 });
  const cooled = advance(paced.state, 21, { ships: 1 });
  assert.equal(cooled.state.window.length, 0);
  const next = Debt.tick(cooled.state, 1, { ships: 2 });
  assert.equal(next.gained, 1.6);
  assert.equal(next.state.debt, 3.2);
  const reset = Debt.tick(first.state, 1, { ships: 2 });
  assert.equal(reset.gained, 0);
  assert.equal(reset.state.debt, 0);
  assert.equal(reset.state.seen, 2);
  assert.equal(reset.state.window.length, 0);
});

test('paying debt down costs engineer time and a hitch cannot clear the meter', () => {
  const open = Debt.setPaying({ ...blank(0), debt: 20 }, true);
  assert.equal(open.paying, true);
  assert.equal(Debt.workMult(open), 0.55);
  assert.equal(Debt.workMult(blank(0)), 1);
  const paid = advance(open, 10, { ships: 0, engineers: 2 });
  assert.equal(paid.state.debt, 11);
  assert.equal(paid.state.paying, true);
  assert.equal(Debt.view(paid.state, { engineers: 2 }).line, 'Engineers are in the weeds · shipping ×0.55');
  const idle = advance(open, 10, { ships: 0, engineers: 0 });
  assert.equal(idle.state.debt, 20);
  assert.match(Debt.view(idle.state, { engineers: 0 }).line, /engineer/);
  const hitch = Debt.tick(open, 100, { ships: 0, engineers: 1 });
  assert.ok(Math.abs(hitch.state.debt - 19.55) < 1e-9);
  const done = Debt.tick({ ...blank(0), debt: 0.4, paying: true }, 1, { ships: 0, engineers: 1 });
  assert.equal(done.state.debt, 0);
  assert.equal(done.cleared, true);
  assert.equal(done.state.paying, false);
  assert.equal(Debt.workMult(done.state), 1);
  const ignored = advance({ ...blank(0), debt: 10 }, 5, { ships: 0, engineers: 4 });
  assert.equal(ignored.state.debt, 10);
});

test('ignored debt raises outage odds, and an outage takes customers and revenue', () => {
  assert.equal(Debt.outageChancePerSec(0), 0);
  assert.equal(Debt.outageChancePerSec(30), 0);
  assert.equal(Debt.outageChancePerSec(65), 0.005);
  assert.equal(Debt.outageChancePerSec(100), 0.02);
  assert.match(Debt.view({ ...blank(0), debt: 100 }).line, /every 50s/);
  assert.match(Debt.view({ ...blank(0), debt: 10 }).line, /quiet/);
  const quiet = Debt.tick({ ...blank(0), debt: 30 }, 1, { ships: 0, rng: () => 0, users: 100, cash: 1000 });
  assert.equal(quiet.hit, null);
  const miss = Debt.tick({ ...blank(0), debt: 100 }, 1, { ships: 0, rng: () => 0.02, users: 100, cash: 1000 });
  assert.equal(miss.hit, null);
  const office = { ships: 0, engineers: 0, users: 100, cash: 1000, revenue: 500, rng: () => 0 };
  const hit = Debt.tick({ ...blank(0), debt: 100 }, 1, office);
  assert.equal(hit.hit.users, 12);
  assert.equal(hit.hit.cash, 80);
  assert.equal(hit.hit.revenue, 40);
  assert.equal(hit.state.penalty, 18);
  assert.equal(Debt.revenueMult(hit.state), 0.7);
  assert.match(Debt.view(hit.state).line, /×0\.70/);
  const again = Debt.tick(hit.state, 1, office);
  assert.equal(again.hit, null);
  assert.equal(again.state.penalty, 17);
  const fading = Debt.tick({ ...blank(0), debt: 100, penalty: 0.4 }, 1, office);
  assert.equal(fading.hit, null);
  assert.equal(fading.state.penalty, 0);
  const lone = Debt.outageHit({ users: 1, cash: 5, revenue: 0 });
  assert.equal(lone.users, 1);
  assert.equal(lone.cash, 0);
  const empty = Debt.outageHit({ users: 0, cash: 0, revenue: 0 });
  assert.equal(empty.users, 0);
  assert.equal(empty.cash, 0);
  assert.equal(empty.revenue, 0);
  const warm = Debt.tick({ ...blank(0), debt: 65 }, 1, { ships: 0, rng: () => 0.004, users: 8, cash: 0, revenue: 250 });
  assert.equal(warm.hit.users, 1);
  assert.equal(warm.hit.revenue, 20);
  const edge = Debt.tick({ ...blank(0), debt: 65 }, 1, { ships: 0, rng: () => 0.005, users: 8 });
  assert.equal(edge.hit, null);
});

test('junk and old saves hydrate without inventing debt', () => {
  const clean = Debt.hydrate(undefined);
  assert.equal(clean.debt, 0);
  assert.equal(clean.seen, null);
  assert.equal(clean.paying, false);
  const junk = Debt.hydrate({
    debt: 250,
    paying: true,
    penalty: 99,
    seen: -3,
    window: [1, 50, 'x', -1],
  });
  assert.equal(junk.debt, 100);
  assert.equal(junk.paying, true);
  assert.equal(junk.penalty, 18);
  assert.equal(junk.seen, 0);
  assert.equal(junk.window.length, 1);
  assert.equal(junk.window[0], 1);
  assert.equal(Debt.serialize(), null);
  const nope = Debt.hydrate('nope');
  assert.equal(nope.debt, 0);
  assert.equal(nope.seen, null);
});

test('the office wires the meter, the slowdown, and the offline shell', () => {
  assert.match(play, /\/tycoon\/techdebt\.js/);
  assert.match(play, /function debtDealMult\(\)/);
  assert.match(play, /function debtWorkMult\(\)/);
  assert.match(play, /soc2DealMult\(\) \* debtDealMult\(\)/);
  assert.match(play, /\* debtWorkMult\(\)/);
  assert.match(play, /TycoonTechDebt\.hydrate\(p\.techDebt\)/);
  assert.match(play, /p\.techDebt = techDebt/);
  assert.match(play, /TycoonTechDebt\.tickLive\(dt\)/);
  assert.match(play, /VARIANT\.id === 'beagle'/);
  assert.match(sw, /'\/tycoon\/techdebt\.js'/);
  assert.doesNotMatch(src, /localStorage\.clear|removeItem\('startup-tycoon/);
});
