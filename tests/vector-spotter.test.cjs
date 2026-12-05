const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/vectordefense.js'), 'utf8');
const sandbox = { Utils: { sfx() {} } };
vm.runInContext(src + '\nglobalThis.VectorDefenseGame = VectorDefenseGame;', vm.createContext(sandbox), { filename: 'js/vectordefense.js' });
const rules = sandbox.VectorDefenseGame.rules;

test('Quill marks the raider closest to the exit', () => {
  const list = [{ d: 10 }, { d: 80 }, { d: 40 }];
  assert.equal(rules.foremostIndex(list), 1);
  assert.equal(rules.foremostIndex([]), -1);
});

test('a mark boosts one hit and still leaves the first raider standing', () => {
  const pulse = rules.turrets.pulse.dmg;
  const quiet = rules.markedDamage(pulse, 'quiet', true);
  const fair = rules.markedDamage(pulse, 'fair', true);
  const sharp = rules.markedDamage(pulse, 'sharp', true);
  assert.ok(quiet < fair && fair < sharp);
  assert.equal(rules.markedDamage(pulse, 'sharp', false), pulse);
  const first = rules.enemyStats(1).hp;
  assert.ok(sharp < first, 'sharp mark ' + sharp + ' clears a ' + first + ' raider alone');
});

test('a hidden cabinet button stays off the phone row', () => {
  const css = readFileSync(join(__dirname, '..', 'css/games.css'), 'utf8');
  assert.match(css, /\.game-controls button\[hidden\][\s\S]{0,80}display:\s*none !important/);
});

test('Quill advises and does not touch the treasury', () => {
  assert.match(rules.spotterCall(2, true, false), /rail/);
  assert.match(rules.spotterCall(0, true, false), /pulse/);
  assert.match(rules.spotterCall(1, false, true), /turrets take the shot/);
  assert.doesNotMatch(src, /tendSpotter[\s\S]{0,400}cash\s*[-+]=/);
});
