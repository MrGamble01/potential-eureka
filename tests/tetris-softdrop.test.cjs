const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/tetris.js'), 'utf8');
const sandbox = { Utils: { sfx() {} } };
vm.runInContext(src + '\nglobalThis.TetrisGame = TetrisGame;', vm.createContext(sandbox), { filename: 'js/tetris.js' });
const rules = sandbox.TetrisGame.rules;

test('a soft drop pays one point only when the piece moves down', () => {
  assert.equal(rules.softDropAward(true), 1);
  assert.equal(rules.softDropAward(false), 0);
  assert.match(src, /score \+= softDropAward\(dropped\)/);
});
