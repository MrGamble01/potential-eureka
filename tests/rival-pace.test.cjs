const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'tycoon/rival-pace.js'), 'utf8');
const sandbox = {};
vm.runInContext(src, vm.createContext(sandbox), { filename: 'tycoon/rival-pace.js' });
const RivalPace = sandbox.RivalPace;
const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');

test('the rival never gains on a bad clock', () => {
  assert.equal(RivalPace.step('hard', 1, 1e6, 0), 0);
  assert.equal(RivalPace.step('hard', 1, 1e6, -4), 0);
  assert.equal(RivalPace.step('easy', -3, 0, 1), 0);
  for (const tier of ['easy', 'normal', 'hard']) {
    assert.ok(RivalPace.step(tier, -8, 1e6, 1) > 0, tier);
  }
});

test('every pace can be beaten by a steady office', () => {
  const target = 1e6;
  const easy = RivalPace.step('easy', 0, target, 1);
  const normal = RivalPace.step('normal', 0, target, 1);
  const hard = RivalPace.step('hard', 9, target, 1);
  assert.ok(easy < normal && normal < hard);
  assert.ok(hard < RivalPace.playerRate(target));
});

test('a new season keeps the pace and the save shape', () => {
  assert.match(play, /tycoon-rival-pace/);
  assert.match(play, /p\.rivalRace = \{ rev: rivalRev, done: rivalDone, name: rivalName \}/);
  const init = play.slice(play.indexOf('function initRival'), play.indexOf('function updateRival'));
  assert.doesNotMatch(init, /removeItem|rivalPace = 'normal'/);
  assert.doesNotMatch(src, /rivalRace|localStorage/);
});
