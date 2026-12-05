const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/game2048.js'), 'utf8');
const sandbox = { Utils: { sfx() {} } };
vm.runInContext(src + '\nglobalThis.Game2048 = Game2048;', vm.createContext(sandbox), { filename: 'js/game2048.js' });
const rules = sandbox.Game2048.rules;

function empty() {
  return Array.from({ length: 4 }, () => Array(4).fill(0));
}

test('Ply names a slide that merges, and skips a slide that does not move', () => {
  const row = empty();
  row[0][0] = 2;
  row[0][1] = 2;
  assert.equal(rules.plyHint(row), 'L');
  const down = empty();
  down[0][0] = 2;
  down[1][0] = 2;
  const vertical = rules.plyHint(down);
  assert.ok(vertical === 'U' || vertical === 'D');
  assert.ok(rules.applySlide(down, vertical).gained > 0);
  const stuck = empty();
  stuck[0][0] = 2;
  stuck[0][1] = 4;
  stuck[1][0] = 4;
  stuck[1][1] = 2;
  const hint = rules.plyHint(stuck);
  if (hint) assert.equal(rules.applySlide(stuck, hint).changed, true);
});

test('the note names a direction only while Ply is pointing', () => {
  assert.equal(rules.plyNote(null, false), 'Ply is watching.');
  assert.equal(rules.plyNote(null, true), 'Ply sees no slide.');
  assert.equal(rules.plyNote('L', true), 'Ply: slide left.');
  assert.ok(rules.ply.quiet.wait > rules.ply.fair.wait);
  assert.ok(rules.ply.sharp.wait < rules.ply.fair.wait);
});
