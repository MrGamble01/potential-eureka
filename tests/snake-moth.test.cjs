const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/snake.js'), 'utf8');
const sandbox = { Utils: { sfx() {}, highScore: { load() { return 0; } } } };
vm.runInContext(src + '\nglobalThis.SnakeGame = SnakeGame;', vm.createContext(sandbox), { filename: 'js/snake.js' });
const rules = sandbox.SnakeGame.rules;

function legal(mark, body, dir) {
  assert.notEqual(mark.x, body[0].x - dir.x || mark.y === body[0].y && false);
  const step = rules.nextCell(body[0].x, body[0].y, { x: Math.sign(mark.x - body[0].x), y: Math.sign(mark.y - body[0].y) }, rules.cols, rules.rows, false);
  assert.equal(step.dead, false);
  assert.equal(step.x, mark.x);
  assert.equal(step.y, mark.y);
  assert.equal(rules.hitsSelf(body, mark.x, mark.y, false), false);
  assert.ok(!(mark.x === body[0].x - dir.x && mark.y === body[0].y - dir.y));
}

test('Moth only points at a cell the snake can enter', () => {
  const body = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }];
  const dir = { x: 1, y: 0 };
  const food = { x: 8, y: 5 };
  for (const tier of ['fair', 'sharp']) {
    const mark = rules.mothLook(body, dir, food, rules.cols, rules.rows, false, [], tier);
    assert.ok(mark, tier);
    legal(mark, body, dir);
  }
  const blocked = rules.mothLook(body, dir, { x: 5, y: 2 }, rules.cols, rules.rows, false, [{ x: 6, y: 5 }], 'quiet');
  assert.ok(blocked);
  legal(blocked, body, dir);
  assert.notEqual(blocked.x, 6);
});

test('every Moth difficulty leaves a shorter safe step', () => {
  const body = [{ x: 5, y: 5 }, { x: 4, y: 5 }];
  const dir = { x: 1, y: 0 };
  const open = rules.mothLook(body, dir, { x: 8, y: 5 }, rules.cols, rules.rows, false, [], 'sharp');
  const fair = rules.mothLook(body, dir, { x: 8, y: 5 }, rules.cols, rules.rows, false, [], 'fair');
  assert.ok(open.dist > open.best);
  assert.ok(fair.dist > fair.best);
  const quiet = rules.mothLook(body, dir, { x: 5, y: 2 }, rules.cols, rules.rows, false, [{ x: 6, y: 5 }], 'quiet');
  assert.ok(quiet.dist > quiet.best);
  assert.equal(rules.mothLook(body, dir, { x: 8, y: 5 }, rules.cols, rules.rows, false, [], 'quiet'), null);
});
