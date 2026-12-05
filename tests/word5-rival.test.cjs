const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/word5.js'), 'utf8');
const sandbox = {};
vm.runInContext(src + '\nglobalThis.WordFiveGame = WordFiveGame;', vm.createContext(sandbox), { filename: 'js/word5.js' });
const rules = sandbox.WordFiveGame.rules;

function play(secret, level) {
  const guesses = [];
  for (let i = 0; i < rules.rows; i++) {
    const guess = rules.rivalPick(secret, level, guesses);
    guesses.push(guess);
    if (guess === secret) return guesses;
  }
  return guesses;
}

test('Quill opens with a known word and does not announce the answer', () => {
  assert.equal(rules.rivalPick('crane', 'fair', []), 'crane');
  assert.equal(rules.rivalPick('about', 'sharp', []), 'slate');
  assert.equal(rules.rivalPick('about', 'quiet', []), 'audio');
  const solved = rules.rivalStatus('slate', ['slate'], 1, false);
  assert.match(solved, /has it in 1/);
  assert.doesNotMatch(solved, /slate/i);
  assert.match(rules.rivalStatus('crane', [], 0, false), /CRANE/);
});

test('the next guess agrees with the colors Quill already saw', () => {
  const secret = 'world';
  const first = rules.rivalPick(secret, 'fair', []);
  const second = rules.rivalPick(secret, 'fair', [first]);
  assert.equal(rules.score(first, second).join(''), rules.score(first, secret).join(''));
  assert.notEqual(second, first);
});

test('Sharp finds the word inside six guesses', () => {
  for (const secret of ['about', 'crane', 'world', 'zebra']) {
    const guesses = play(secret, 'sharp');
    assert.equal(guesses[guesses.length - 1], secret, secret + ' ' + guesses.join(','));
    assert.ok(guesses.length <= 6, secret);
  }
});
