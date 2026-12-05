const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/memorymatrix.js'), 'utf8');
const sandbox = { Utils: { sfx() {} } };
vm.runInContext(src + '\nglobalThis.MemoryMatrixGame = MemoryMatrixGame;', vm.createContext(sandbox), { filename: 'js/memorymatrix.js' });
const rules = sandbox.MemoryMatrixGame.rules;

test('Lark marks only the opening steps and never names the pad', () => {
  const seq = [4, 1, 8, 2];
  assert.equal(rules.larkPad(seq, 0, 3, 'fair'), 4);
  assert.equal(rules.larkPad(seq, 1, 3, 'fair'), -1);
  assert.equal(rules.larkPad(seq, 0, 4, 'sharp'), 4);
  assert.equal(rules.larkPad(seq, 1, 4, 'sharp'), 1);
  assert.equal(rules.larkPad(seq, 2, 4, 'sharp'), -1);
  assert.equal(rules.larkPad(seq, 0, 1, 'quiet'), 4);
  assert.equal(rules.larkPad(seq, 0, 2, 'quiet'), -1);
  assert.equal(rules.larkPad([], 0, 1, 'fair'), -1);
  assert.equal(rules.larkNote(-1), 'Lark is listening.');
  assert.equal(rules.larkNote(4), 'Lark: this one.');
  assert.doesNotMatch(rules.larkNote(4), /[0-9]/);
  assert.equal(rules.lark.sharp.steps, 2);
  assert.ok(rules.lark.quiet.rounds < rules.lark.fair.rounds);
});
