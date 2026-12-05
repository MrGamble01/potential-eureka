const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/inkflip.js'), 'utf8');
const sandbox = { Utils: { sfx() {} } };
vm.runInContext(src + '\nglobalThis.InkflipGame = InkflipGame;', vm.createContext(sandbox), { filename: 'js/inkflip.js' });
const rules = sandbox.InkflipGame.rules;

const spread = [
  { r: 0, c: 0, n: 1 },
  { r: 2, c: 3, n: 2 },
  { r: 1, c: 1, n: 3 },
  { r: 0, c: 7, n: 0 },
];

function isListed(pick) {
  return spread.some(m => m.n > 0 && m.r === pick.r && m.c === pick.c && m.n === pick.n);
}

test('Sable only plays a square that flips a disc', () => {
  for (const tier of ['easy', 'normal', 'hard']) {
    const pick = rules.housePick(spread, tier);
    assert.ok(isListed(pick), tier);
    assert.ok(pick.n > 0);
    assert.notEqual(pick.r + ',' + pick.c, '0,7');
  }
});

test('every Sable difficulty leaves the richer square', () => {
  const easy = rules.housePick(spread, 'easy');
  const normal = rules.housePick(spread, 'normal');
  const hard = rules.housePick(spread, 'hard');
  for (const pick of [easy, normal, hard]) {
    assert.ok(pick.score < pick.bestScore);
  }
  assert.notEqual(easy.score, hard.score);
  assert.equal(rules.housePick([{ r: 4, c: 5, n: 1 }], 'hard').r, 4);
});

test('a reply on the opening table is a real capture', () => {
  const board = rules.empty();
  const opened = rules.captured(board, 2, 3, rules.me);
  board[2][3] = rules.me;
  for (const [r, c] of opened) board[r][c] = rules.me;
  const house = [];
  for (let r = 0; r < rules.size; r++) {
    for (let c = 0; c < rules.size; c++) {
      const got = rules.captured(board, r, c, rules.them);
      if (got.length) house.push({ r, c, n: got.length });
    }
  }
  assert.ok(house.length > 1);
  for (const tier of ['easy', 'normal', 'hard']) {
    const pick = rules.housePick(house, tier);
    const again = rules.captured(board, pick.r, pick.c, rules.them);
    assert.equal(again.length, pick.n);
    const scores = new Set(house.map(m => rules.houseScore(m)));
    if (scores.size > 1) assert.ok(pick.score < pick.bestScore);
  }
});
