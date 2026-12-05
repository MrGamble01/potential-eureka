const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/wordcascade.js'), 'utf8');
const sandbox = { Utils: { sfx() {} } };
vm.runInContext(src + '\nglobalThis.WordCascadeGame = WordCascadeGame;', vm.createContext(sandbox), { filename: 'js/wordcascade.js' });
const rules = sandbox.WordCascadeGame.rules;

function board(rows) {
  const width = Math.max(...rows.map(row => row.length));
  return rows.map(row => row.padEnd(width, '.').split('').map(ch => (ch === '.' ? null : ch)));
}

test('Fern only names a real word, and she does not change the board', () => {
  const grid = board(['quiz', 'zoo.', 'cat.']);
  const before = JSON.stringify(grid);
  for (const tier of ['quiet', 'fair', 'sharp']) {
    const pick = rules.fernPick(grid, tier);
    assert.ok(pick, tier);
    assert.equal(rules.isWord(pick.word), true, tier);
    assert.equal(pick.cells.map(c => grid[c.r][c.c]).join(''), pick.word, tier);
  }
  assert.equal(JSON.stringify(grid), before);
});

test('every Fern difficulty leaves a richer word', () => {
  const grid = board(['quiz', 'zoo.', 'cat.']);
  const picks = ['quiet', 'fair', 'sharp'].map(tier => rules.fernPick(grid, tier));
  for (const pick of picks) assert.ok(pick.val < pick.best, pick.word + ' ' + pick.val);
  assert.equal(picks[0].word, 'cat');
  assert.notEqual(picks[0].word, picks[2].word);
  assert.equal(rules.fernPick(board(['ab', 'cd']), 'fair'), null);
});
