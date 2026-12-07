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

const grid = [
  [1, 1, 1, 1, 1],
  [1, 0, 0, 0, 1],
  [1, 1, 1, 0, 1],
  [1, 1, 1, 0, 1],
  [1, 1, 1, 1, 1],
];
const from = { r: 1, c: 1 };
const goal = { r: 3, c: 3 };

test('Wisp walks toward a gem and stops short of the exit', () => {
  const gems = [{ r: 1, c: 3 }];
  const onGem = rules.scoutCell(grid, from, gems, goal, 6);
  assert.equal(onGem.r, 1);
  assert.equal(onGem.c, 3);
  const one = rules.scoutCell(grid, from, gems, goal, 1);
  assert.equal(one.r, 1);
  assert.equal(one.c, 2);
  const stay = rules.scoutCell(grid, from, gems, goal, 0);
  assert.equal(stay.r, from.r);
  assert.equal(stay.c, from.c);
  const towardExit = rules.scoutCell(grid, from, [], goal, 9);
  assert.ok(!(towardExit.r === goal.r && towardExit.c === goal.c));
  assert.equal(towardExit.r, 2);
  assert.equal(towardExit.c, 3);
  assert.equal(grid[onGem.r][onGem.c], 0);
});

test('a longer reach never lands on a wall, and sharp sees farther than quiet', () => {
  const carved = rules.carve(rules.rows, rules.cols, () => 0.3);
  const start = { r: 1, c: 0 };
  const exit = { r: rules.rows - 2, c: rules.cols - 1 };
  for (const name of ['quiet', 'fair', 'sharp']) {
    const cell = rules.scoutCell(carved, start, [], exit, rules.scout[name].reach);
    assert.equal(carved[cell.r][cell.c], 0, name);
    assert.ok(!(cell.r === exit.r && cell.c === exit.c), name + ' stood on the exit');
  }
  assert.ok(rules.scout.quiet.reach < rules.scout.fair.reach);
  assert.ok(rules.scout.fair.reach < rules.scout.sharp.reach);
  assert.ok(rules.scout.sharp.sight < 3, 'the lamp is a pocket, not the maze');
});
