const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/crateescape.js'), 'utf8');
const sandbox = { Utils: { sfx() {} } };
vm.runInContext(src + '\nglobalThis.CrateEscapeGame = CrateEscapeGame;', vm.createContext(sandbox), { filename: 'js/crateescape.js' });
const rules = sandbox.CrateEscapeGame.rules;

function room() {
  return [
    [true, true, true, true, true, true],
    [true, false, false, false, false, true],
    [true, false, false, false, false, true],
    [true, true, true, true, true, true],
  ];
}

test('Wick points at the push that moves a crate closer, and not at one already home', () => {
  const wall = room();
  const hint = rules.lampHint(wall, [[2, 1]], [[4, 1]], [1, 1]);
  assert.equal(hint.dir, 'right');
  assert.equal(hint.crate[0], 2);
  assert.equal(hint.crate[1], 1);
  assert.equal(rules.lampHint(wall, [[4, 1]], [[4, 1]], [1, 1]), null);
  const corridor = [
    [true, true, true, true, true],
    [true, false, false, false, true],
    [true, true, true, true, true],
  ];
  assert.equal(rules.lampHint(corridor, [[2, 1]], [[1, 1]], [1, 1]), null);
});

test('the note names a direction only when Wick is actually pointing', () => {
  assert.equal(rules.lampNote(null, false), 'Wick is watching.');
  assert.equal(rules.lampNote(null, true), 'Wick sees no closer push.');
  assert.equal(rules.lampNote({ crate: [2, 1], dir: 'left' }, true), 'Wick: that crate, left.');
  assert.equal(rules.lamp.fair.wait, 4);
  assert.ok(rules.lamp.quiet.wait > rules.lamp.fair.wait);
  assert.ok(rules.lamp.sharp.wait < rules.lamp.fair.wait);
});

test('a generated room only gets a hint Wick could legally push', () => {
  for (let level = 1; level <= 6; level++) {
    const puzzle = rules.genLevel(level);
    const hint = rules.lampHint(puzzle.wall, puzzle.crates, puzzle.goals, puzzle.player);
    if (!hint) continue;
    const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[hint.dir];
    const side = [hint.crate[0] - dx, hint.crate[1] - dy];
    const step = rules.tryPush(puzzle.wall, puzzle.crates, side, hint.dir);
    assert.equal(step && step.pushed, true, 'level ' + level);
    const moved = step.crates.find(c => c[0] === hint.crate[0] + dx && c[1] === hint.crate[1] + dy);
    assert.ok(moved, 'level ' + level);
  }
});
