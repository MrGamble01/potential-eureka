const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/life.js'), 'utf8');
const sandbox = {};
vm.runInContext(src + '\nglobalThis.LifeGame = LifeGame;', vm.createContext(sandbox), { filename: 'js/life.js' });
const rules = sandbox.LifeGame.rules;

function grid(rows) {
  return rows.map(row => row.split('').map(ch => (ch === '#' ? 1 : 0)));
}

const board = grid([
  '##..',
  '....',
  '....',
]);

test('Spark only marks a dead cell that touches the pattern', () => {
  for (const tier of ['easy', 'normal', 'hard']) {
    const mark = rules.sparkPick(board, tier);
    assert.ok(mark, tier);
    assert.equal(board[mark.r][mark.c], 0);
    assert.ok(mark.r >= 0 && mark.c >= 0 && mark.r < board.length && mark.c < board[0].length);
    assert.ok(rules.neighborsOf(board, mark.r, mark.c) > 0);
  }
  assert.equal(rules.sparkPick(grid(['...','...']), 'hard'), null);
});

test('every Spark difficulty leaves the livelier cell', () => {
  const easy = rules.sparkPick(board, 'easy');
  const normal = rules.sparkPick(board, 'normal');
  const hard = rules.sparkPick(board, 'hard');
  for (const mark of [easy, normal, hard]) {
    assert.ok(mark.pop < mark.bestPop, mark.pop + ' vs ' + mark.bestPop);
  }
  const only = grid(['#.', '..']);
  const lone = rules.sparkPick(only, 'hard');
  assert.equal(lone.pop, lone.bestPop);
});
