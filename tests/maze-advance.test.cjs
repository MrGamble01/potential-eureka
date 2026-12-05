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
const next = (state, event) => JSON.parse(JSON.stringify(sandbox.MazeGame.rules.nextAdvance(state, event)));
const idle = { waiting: false, held: false, visible: true };

test('a clear builds on screen, and a hidden clear waits until the maze is back', () => {
  const armed = next(idle, 'arm');
  assert.deepEqual(armed, { waiting: true, held: false, build: false });
  assert.deepEqual(next({ ...armed, visible: true }, 'fire'), { waiting: false, held: false, build: true });
  assert.deepEqual(next({ ...armed, visible: false }, 'fire'), { waiting: false, held: true, build: false });
  assert.deepEqual(next({ waiting: false, held: true, visible: true }, 'show'), { waiting: false, held: false, build: true });
});

test('leaving during the pause, or starting over, does not build a maze off to the side', () => {
  const armed = next(idle, 'arm');
  const left = next({ ...armed, visible: false }, 'leave');
  assert.deepEqual(left, { waiting: false, held: true, build: false });
  assert.equal(next({ ...left, visible: false }, 'fire').build, false);
  assert.deepEqual(next(armed, 'reset'), { waiting: false, held: false, build: false });
  assert.equal(next({ waiting: false, held: false, visible: true }, 'fire').build, false);
});
