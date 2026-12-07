const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'homeless-village/js/reed.js'), 'utf8');
const sandbox = {};
vm.runInContext(src, vm.createContext(sandbox), { filename: 'homeless-village/js/reed.js' });
const Reed = sandbox.Reed;

const chores = [
  { id: 'rest', ok: true },
  { id: 'scavenge', ok: true },
  { id: 'forage', ok: true },
  { id: 'trade', ok: false },
  { id: 'not-a-chore', ok: true },
];

test('Reed only names a chore that is already allowed', () => {
  for (const tier of ['easy', 'normal', 'hard']) {
    const pick = Reed.pick(chores, tier);
    assert.ok(['rest', 'scavenge', 'forage'].includes(pick.id), tier);
    assert.notEqual(pick.id, 'trade');
    assert.notEqual(pick.id, 'not-a-chore');
  }
  assert.equal(Reed.pick([{ id: 'trade', ok: false }], 'hard'), null);
});

test('every Reed difficulty leaves the richer chore', () => {
  const easy = Reed.pick(chores, 'easy');
  const normal = Reed.pick(chores, 'normal');
  const hard = Reed.pick(chores, 'hard');
  for (const pick of [easy, normal, hard]) {
    assert.ok(pick.worth < pick.bestWorth);
  }
  assert.notEqual(easy.worth, hard.worth);
  const only = Reed.pick([{ id: 'scavenge', ok: true }], 'hard');
  assert.equal(only.worth, only.bestWorth);
});

test('Reed does not touch the camp save', () => {
  const ui = readFileSync(join(__dirname, '..', 'homeless-village/js/ui.js'), 'utf8');
  assert.match(ui, /hv-reed/);
  assert.doesNotMatch(ui, /localStorage\.setItem\(SAVE_KEY/);
  assert.match(ui, /function reedRefresh/);
  assert.doesNotMatch(src, /doAction|homeless_village_v1/);
});
