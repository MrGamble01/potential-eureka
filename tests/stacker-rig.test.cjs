const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/stacker.js'), 'utf8');
const sandbox = { Utils: { sfx() {} } };
vm.runInContext(src + '\nglobalThis.StackerGame = StackerGame;', vm.createContext(sandbox), { filename: 'js/stacker.js' });
const rules = sandbox.StackerGame.rules;

function oneBite(tier) {
  const w = rules.width === 420 ? 180 : 180;
  const topX = 0;
  for (let x = -w; x <= w; x++) {
    const choice = rules.rigDrop(x, topX, w, tier, rules.perfectTol);
    if (!choice.drop) continue;
    const landed = rules.landOn({ x, w }, { x: topX, w }, rules.perfectTol);
    return { choice, landed, w };
  }
  return null;
}

test('Rig only drops a real overlap, and never the perfect snap', () => {
  for (const tier of ['quiet', 'fair', 'sharp']) {
    const bite = oneBite(tier);
    assert.ok(bite, tier);
    assert.equal(bite.choice.perfect, false, tier);
    assert.ok(bite.choice.overlap > 0, tier);
    assert.equal(bite.landed.miss, false, tier);
    assert.ok(bite.landed.w < bite.w, tier);
  }
});

test('a perfect player keeps the full block at every difficulty', () => {
  const w = 180;
  for (const tier of ['quiet', 'fair', 'sharp']) {
    const perfect = rules.rigDrop(0, 0, w, tier, rules.perfectTol);
    assert.equal(perfect.drop, false, tier);
    assert.equal(perfect.perfect, true, tier);
    const kept = rules.landOn({ x: 0, w }, { x: 0, w }, rules.perfectTol);
    assert.equal(kept.perfect, true);
    assert.equal(kept.w, w);
    const quiet = rules.rigDrop(-w * 0.5, 0, w, 'quiet', rules.perfectTol);
    const sharp = rules.rigDrop(-w * 0.5, 0, w, 'sharp', rules.perfectTol);
    assert.equal(quiet.drop, true);
    assert.equal(sharp.drop, false);
  }
});
