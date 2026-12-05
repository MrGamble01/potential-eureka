const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/snake.js'), 'utf8');
const sandbox = { Utils: { sfx() {} } };
vm.runInContext(src + '\nglobalThis.SnakeGame = SnakeGame;', vm.createContext(sandbox), { filename: 'js/snake.js' });
const rules = sandbox.SnakeGame.rules;

test('pause freezes the play clock, and resume does not bill the time away', () => {
  assert.equal(rules.playClock(1000, false, 0, 0), 1000);
  assert.equal(rules.playClock(9000, true, 1000, 0), 1000);
  const offset = rules.resumeOffset(0, 9000, 1000);
  assert.equal(offset, 8000);
  assert.equal(rules.playClock(9000, false, 0, offset), 1000);
  assert.equal(rules.playClock(11000, false, 0, offset), 3000);
});

test('a ghost that was live at the pause is still live when play resumes', () => {
  const pausedAt = 5000;
  const ghostUntil = pausedAt + 8000;
  const wall = pausedAt + 20000;
  const offset = rules.resumeOffset(0, wall, pausedAt);
  const now = rules.playClock(wall, false, 0, offset);
  assert.ok(now < ghostUntil);
  assert.equal(ghostUntil - now, 8000);
});
