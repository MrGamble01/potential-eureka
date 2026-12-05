const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/maze.js'), 'utf8');
const sandbox = {
  localStorage: { getItem() { return '0'; }, setItem() {} },
  setInterval() { return 1; },
  clearInterval() {},
  Utils: { sfx() {}, delay() { return Promise.resolve(); } },
};
vm.runInContext(src + '\nglobalThis.MazeGame = MazeGame;', vm.createContext(sandbox), { filename: 'js/maze.js' });
const rules = sandbox.MazeGame.rules;

test('a locked phone is not billed against the maze par', () => {
  assert.equal(rules.clockGap(200), 200);
  assert.equal(rules.clockGap(1000), 1000);
  assert.equal(rules.clockGap(1001), 0);
  assert.equal(rules.clockGap(60000), 0);
  assert.equal(rules.clockGap(0), 0);
  assert.equal(rules.clockGap(-5), 0);
  assert.equal(rules.clockGap(NaN), 0);
  assert.equal(rules.clockGap(Infinity), 0);
});
