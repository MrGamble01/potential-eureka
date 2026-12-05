const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/minesweeper.js'), 'utf8');
const sandbox = { Utils: { sfx() {} } };
vm.runInContext(src + '\nglobalThis.MinesweeperGame = MinesweeperGame;', vm.createContext(sandbox), { filename: 'js/minesweeper.js' });
const rules = sandbox.MinesweeperGame.rules;

function board(cols, rows, fill) {
  return Array.from({ length: cols * rows }, (_, i) => fill(Math.floor(i / cols), i % cols));
}

test('Dot rings the square a satisfied number already proves safe', () => {
  const cells = board(3, 3, (r, c) => ({ revealed: true, flagged: false, count: 0 }));
  cells[1 * 3 + 1].count = 1;
  cells[1 * 3 + 0].revealed = false;
  cells[1 * 3 + 0].flagged = true;
  cells[1 * 3 + 2].revealed = false;
  cells[1 * 3 + 2].mine = true;
  const hint = rules.dotHint(cells, 3, 3);
  assert.equal(hint.r, 1);
  assert.equal(hint.c, 2);
  assert.equal(rules.dotNote(hint, true), 'Dot: this square is safe.');
  assert.doesNotMatch(rules.dotNote(hint, true), /2/);
});

test('Dot stays quiet when the numbers do not prove a square', () => {
  const cells = board(3, 3, () => ({ revealed: false, flagged: false, count: 0 }));
  cells[0].revealed = true;
  cells[0].count = 1;
  assert.equal(rules.dotHint(cells, 3, 3), null);
  assert.equal(rules.dotNote(null, false), 'Dot is listening.');
  assert.equal(rules.dotNote(null, true), 'Dot sees no sure square.');
  assert.ok(rules.dot.quiet.wait > rules.dot.fair.wait);
  assert.ok(rules.dot.sharp.wait < rules.dot.fair.wait);
});

test('a shared mine makes the extra squares safe', () => {
  const cells = board(3, 2, () => ({ revealed: false, flagged: false, count: 0 }));
  cells[0].revealed = true;
  cells[0].count = 1;
  cells[1].revealed = true;
  cells[1].count = 1;
  const hint = rules.dotHint(cells, 3, 2);
  assert.equal(hint.r, 0);
  assert.equal(hint.c, 2);
});
