const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const staff = require('../tycoon/staff-math.js');

test('weekly pay is half a feature per minute, and severance is two weeks', () => {
  assert.equal(staff.weeklyPayFor(8, false), 4);
  assert.equal(staff.weeklyPayFor(8, true), 6);
  assert.equal(staff.weeklyPayFor(5, false), 3);
  assert.equal(staff.weeklyPayFor(26, false), 13);
  assert.equal(staff.weeklyPayFor(0, false), 4);
  assert.equal(staff.severance(4), 8);
  assert.equal(staff.severance(6), 12);
  assert.equal(staff.severance(0), 0);
});

test('firing saves less payroll than the desk was shipping', () => {
  const quote = staff.quote(4, 8, 1);
  assert.equal(quote.payPerMin, 4);
  assert.equal(quote.severance, 8);
  assert.equal(quote.shippingPerMin, 15);
  assert.ok(quote.shippingPerMin > quote.payPerMin);
  assert.equal(staff.shippingPerMin(8, 1.3), 20);
  assert.equal(quote.moraleDrop, 8);
  assert.equal(quote.moraleRecover, 5);
  assert.equal(quote.recoverSeconds, 45);
});

test('severance cannot take cash below zero, and an empty roster cannot be fired', () => {
  assert.deepEqual(staff.applySeverance(100, 8), { cash: 92, paid: 8, short: 0, due: 8 });
  assert.deepEqual(staff.applySeverance(3.2, 8), { cash: 0, paid: 3.2, short: 4.8, due: 8 });
  assert.deepEqual(staff.applySeverance(0, 8), { cash: 0, paid: 0, short: 8, due: 8 });
  assert.equal(staff.applySeverance(NaN, 8).cash, 0);
  assert.equal(staff.canFire(0), false);
  assert.equal(staff.canFire(1), true);
  assert.equal(staff.canFire(-3), false);
});

test('payroll ticks in whole dollars and a second pulse does not double-charge the same minute', () => {
  const perSec = staff.payrollPerSecond([4, 6]);
  assert.ok(Math.abs(perSec - 10 / 60) < 1e-12);
  const first = staff.chargePayroll(100, 0, 30, perSec);
  assert.equal(first.paid, 5);
  assert.equal(first.cash, 95);
  const second = staff.chargePayroll(first.cash, first.accrued, 30, perSec);
  assert.equal(second.paid, 5);
  assert.equal(second.cash, 90);
  const broke = staff.chargePayroll(1, 0, 60, perSec);
  assert.equal(broke.cash, 0);
  assert.equal(broke.paid, 1);
  const still = staff.chargePayroll(broke.cash, 50, 60, perSec);
  assert.equal(still.paid, 0);
  assert.ok(still.accrued < 1);
  const left = [4, 6, 4];
  left.splice(1, 1);
  assert.equal(staff.payrollPerSecond(left), 8 / 60);
});

test('names stay unique, and a full roster gets a numbered extra', () => {
  assert.equal(staff.pickName([], 0, 'eng'), 'Avery');
  assert.equal(staff.pickName(['Avery'], 0, 'eng'), 'Blair');
  assert.equal(staff.pickName([], 0, 'beagle'), 'Biscuit');
  const all = staff.NAMES.slice();
  const extra = staff.pickName(all, 0, 'eng');
  assert.equal(extra, 'Avery 21');
});

test('the fire dialog, roster, and save fields are wired without a new save key', () => {
  const root = join(__dirname, '..');
  const play = readFileSync(join(root, 'tycoon/play.html'), 'utf8');
  const sw = readFileSync(join(root, 'sw.js'), 'utf8');
  assert.match(play, /startup-tycoon-v7/);
  assert.match(play, /\/tycoon\/staff-math\.js/);
  assert.match(sw, /'\/tycoon\/staff-math\.js'/);
  assert.match(play, /id="fire-modal"/);
  assert.match(play, /id="team-roster"/);
  assert.match(play, /id="payroll-line"/);
  assert.match(play, /ideaWorkerNames/);
  assert.match(play, /ideaWorkerPay/);
  const fireAt = play.indexOf('function confirmFire');
  assert.ok(fireAt > 0);
  const fireBlock = play.slice(fireAt, fireAt + 900);
  assert.doesNotMatch(fireBlock, /window\.confirm/);
  assert.match(fireBlock, /applySeverance/);
});
