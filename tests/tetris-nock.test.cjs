const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/tetris.js'), 'utf8');
const sandbox = { Utils: { sfx() {} } };
vm.runInContext(src + '\nglobalThis.TetrisGame = TetrisGame;', vm.createContext(sandbox), { filename: 'js/tetris.js' });
const rules = sandbox.TetrisGame.rules;

function empty() {
  return Array.from({ length: rules.rows }, () => Array(rules.cols).fill(null));
}

function shapeAt(shape, rot) {
  let s = shape;
  for (let i = 0; i < rot; i++) s = rules.rotate(s);
  return s;
}

function resting(field, pick, shape) {
  const s = shapeAt(shape, pick.rot);
  const here = rules.blocked(field, rules.cols, rules.rows, s, pick.x, pick.y);
  const below = rules.blocked(field, rules.cols, rules.rows, s, pick.x, pick.y + 1);
  return !here && below;
}

test('Nock only names a landing the piece can rest on', () => {
  const field = empty();
  for (let c = 0; c < rules.cols; c++) if (c !== 4) field[rules.rows - 1][c] = '#fff';
  const shape = rules.pieces.I.shape;
  for (const tier of ['quiet', 'fair', 'sharp']) {
    const pick = rules.nockLook(field, rules.cols, rules.rows, shape, tier);
    assert.ok(pick, tier);
    assert.equal(resting(field, pick, shape), true, tier);
    assert.equal(rules.blocked(field, rules.cols, rules.rows, shapeAt(shape, pick.rot), pick.x, pick.y), false);
  }
});

test('every Nock difficulty leaves a better landing', () => {
  const field = empty();
  for (let c = 0; c < rules.cols; c++) if (c !== 4) field[rules.rows - 1][c] = '#fff';
  const shape = rules.pieces.I.shape;
  const picks = ['quiet', 'fair', 'sharp'].map(tier => rules.nockLook(field, rules.cols, rules.rows, shape, tier));
  for (const pick of picks) {
    assert.ok(pick.score < pick.best, 'score ' + pick.score + ' best ' + pick.best);
  }
  assert.notEqual(picks[0].score, picks[2].score);
});
