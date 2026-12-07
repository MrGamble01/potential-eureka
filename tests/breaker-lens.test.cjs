const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/breakout.js'), 'utf8');
const sandbox = { Utils: { sfx() {}, gameLoop() { return { start() {}, stop() {} }; } } };
vm.runInContext(src + '\nglobalThis.BreakoutGame = BreakoutGame;', vm.createContext(sandbox), { filename: 'js/breakout.js' });
const rules = sandbox.BreakoutGame.rules;

test('Lens marks the brick the ball is flying toward and ignores a far one when the reach is short', () => {
  const bricks = [
    { x: 100, y: 40, w: 56, h: 22, hp: 1 },
    { x: 400, y: 40, w: 56, h: 22, hp: 1 },
  ];
  assert.equal(rules.lensBrick(128, 200, 0, -4, bricks, 400, 720, 520), 0);
  assert.equal(rules.lensBrick(128, 200, 0, -4, bricks, 40, 720, 520), -1);
  assert.equal(rules.lensBrick(420, 200, 0, -4, bricks, 400, 720, 520), 1);
});

test('the note names a brick only while the ball is in the air', () => {
  assert.equal(rules.lensNote(-1, false), 'Lens is watching.');
  assert.equal(rules.lensNote(-1, true), 'Lens sees open sky.');
  assert.equal(rules.lensNote(0, true), 'Lens: that brick.');
  assert.doesNotMatch(rules.lensNote(0, true), /[0-9]/);
  assert.ok(rules.lens.quiet.reach < rules.lens.fair.reach);
  assert.ok(rules.lens.sharp.reach > rules.lens.fair.reach);
});
