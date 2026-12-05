const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/lightcycles.js'), 'utf8');
const sandbox = { Utils: { sfx() {}, highScore: { load() { return 0; } } } };
vm.runInContext(src + '\nglobalThis.LightCyclesGame = LightCyclesGame;', vm.createContext(sandbox), { filename: 'js/lightcycles.js' });
const rules = sandbox.LightCyclesGame.rules;

const roads = [
  { dir: 0, ray: 8, pocket: 40 },
  { dir: 1, ray: 3, pocket: 10 },
  { dir: 3, ray: 5, pocket: 20 },
  { dir: 2, ray: 0, pocket: 99 },
];

test('Vale only turns into an open cell', () => {
  const legal = new Set(roads.filter(c => c.ray > 0).map(c => c.dir));
  for (const tier of ['easy', 'normal', 'hard']) {
    const pick = rules.aiPick(roads, tier);
    assert.ok(legal.has(pick.dir), tier);
    assert.ok(pick.ray > 0);
    assert.notEqual(pick.dir, 2);
  }
});

test('every Vale difficulty leaves the longer road', () => {
  const easy = rules.aiPick(roads, 'easy');
  const normal = rules.aiPick(roads, 'normal');
  const hard = rules.aiPick(roads, 'hard');
  for (const pick of [easy, normal, hard]) {
    assert.ok(pick.pocket < pick.bestPocket);
  }
  assert.notEqual(easy.dir, hard.dir);
  assert.equal(rules.aiPick([{ dir: 1, ray: 4, pocket: 8 }], 'hard').dir, 1);
});
