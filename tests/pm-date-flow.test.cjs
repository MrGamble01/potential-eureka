const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const Story = require('../games/pm-date/story.js');

const html = readFileSync(join(__dirname, '..', 'games/pm-date/index.html'), 'utf8');
const css = readFileSync(join(__dirname, '..', 'games/pm-date/pm-date.css'), 'utf8');
const js = readFileSync(join(__dirname, '..', 'games/pm-date/pm-date.js'), 'utf8');

function toChoice(state) {
  let guard = 0;
  while (state.phase !== 'choice' && state.phase !== 'done' && guard++ < 80) {
    state = Story.advance(state);
  }
  return state;
}

test('a mid-meeting save restores the same choice and ignores a second pick', () => {
  let state = toChoice(Story.createGame('Sam'));
  const saved = Story.restore(JSON.parse(JSON.stringify(Story.snapshot(state))));
  assert.equal(saved.phase, 'choice');
  assert.equal(saved.meter, Story.START_METER);
  const next = Story.choose(saved, 'own');
  assert.equal(next.phase, 'echo');
  assert.equal(Story.choose(next, 'ask'), next);
  const again = Story.restore(Story.snapshot(next));
  assert.equal(again.phase, 'echo');
  assert.equal(again.meter, next.meter);
  assert.equal(again.flags.renewal, 'own');
});

test('play again after an ending starts from a clean snapshot', () => {
  let state = toChoice(Story.createGame('Sam'));
  state = Story.choose(state, 'clause');
  state = toChoice(state);
  assert.equal(state.phase, 'done');
  assert.equal(state.ending, 'churn');
  const fresh = Story.createGame('Sam');
  assert.equal(fresh.meter, Story.START_METER);
  assert.equal(fresh.phase, 'line');
  assert.equal(fresh.ending, null);
  assert.equal(Story.restore(Story.snapshot(fresh)).playerName, 'Sam');
});

test('restart confirm, keyboard picks, and focus return stay wired', () => {
  assert.match(html, /id="line" tabindex="0"/);
  assert.match(js, /pmdate-v1/);
  assert.match(js, /Start over\? This playthrough clears from this browser\./);
  assert.match(js, /cancelReveal\(\);\s*revealFull = 'Start over/);
  assert.match(js, /if \(picking \|\| !state \|\| state\.phase !== 'choice'/);
  assert.match(js, /e\.key === 'Escape'/);
  assert.match(js, /if \(el\.restart\) el\.restart\.focus\(\);/);
  assert.match(js, /if \(el\.line\) el\.line\.focus\(\);/);
  assert.match(js, /if \(el\.name\) el\.name\.focus\(\);/);
  assert.match(js, /mode === 'confirm' && \(e\.key === '1' \|\| e\.key === '2'\)/);
  assert.match(js, /if \(e\.repeat && gameKey\)/);
  assert.match(js, /function moveChoice\(delta\)/);
  assert.match(js, /if \(state\.phase === 'done'\) \{\s*hardRestart\(\);\s*return;/);
  assert.match(js, /el\.meterFill\.classList\.toggle\('is-empty', !\(value > 0\)\);/);
  assert.match(js, /if \(el\.line && mode === 'play'\) el\.line\.focus\(\);/);
  assert.match(css, /overflow-x: hidden;/);
  assert.match(css, /\.line:focus-visible/);
  assert.match(css, /\.choice:active \{\s*transform: scale\(0\.97\);/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /\.meter-num \{[\s\S]*font-variant-numeric: tabular-nums;/);
  assert.match(css, /\.meter-fill\.is-empty \{\s*min-width: 0;/);
});

test('a zero-meter meeting save restores as a finished churn', () => {
  const broken = Story.restore({ v: 1, phase: 'choice', meter: 0, sceneIndex: 0, lineIndex: 0 });
  assert.equal(broken.phase, 'done');
  assert.equal(broken.ending, 'churn');
  assert.equal(broken.meter, 0);
  const live = Story.restore({ v: 1, phase: 'choice', meter: 14, sceneIndex: 0, lineIndex: 0 });
  assert.equal(live.phase, 'choice');
  assert.equal(live.meter, 14);
});
