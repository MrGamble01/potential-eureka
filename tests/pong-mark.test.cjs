const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/pong.js'), 'utf8');
const sandbox = { Utils: { sfx() {} } };
vm.runInContext(src + '\nglobalThis.PongGame = PongGame;', vm.createContext(sandbox), { filename: 'js/pong.js' });
const rules = sandbox.PongGame.rules;

function onTable(aim) {
  assert.ok(aim >= 6, 'aim stays below the top rail');
  assert.ok(aim <= rules.height - rules.padH - 6, 'aim stays above the bottom rail');
}

test('Mark only aims at a spot the paddle can stand', () => {
  for (const tier of ['easy', 'normal', 'hard']) {
    const mark = rules.aiMark(80, rules.padH, rules.height, tier);
    onTable(mark.aim);
    onTable(mark.best);
  }
});

test('every Mark difficulty leaves the ball off the paddle', () => {
  const easy = rules.aiMark(80, rules.padH, rules.height, 'easy');
  const normal = rules.aiMark(80, rules.padH, rules.height, 'normal');
  const hard = rules.aiMark(80, rules.padH, rules.height, 'hard');
  for (const mark of [easy, normal, hard]) {
    assert.ok(mark.slip > 0, 'there is room to miss');
    assert.ok(Math.abs(mark.aim - 80) > Math.abs((mark.best + rules.padH / 2) - 80));
  }
  assert.ok(easy.slip > normal.slip);
  assert.ok(normal.slip > hard.slip);
});
