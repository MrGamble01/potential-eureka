const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');
const board = readFileSync(join(__dirname, '..', 'tycoon/leaderboard-ui.js'), 'utf8');

function loadFmtCash() {
  const start = play.indexOf('function fmtCash(n)');
  assert.ok(start >= 0, 'fmtCash is missing from play.html');
  let i = play.indexOf('{', start);
  let depth = 0;
  for (; i < play.length; i++) {
    if (play[i] === '{') depth++;
    else if (play[i] === '}') {
      depth--;
      if (depth === 0) return new Function(play.slice(start, i + 1) + '; return fmtCash;')();
    }
  }
  throw new Error('fmtCash function is unterminated');
}

test('fmtCash keeps HUD figures short from thousands through quadrillions', () => {
  const fmtCash = loadFmtCash();
  assert.equal(fmtCash(0), '0');
  assert.equal(fmtCash(12.9), '12');
  assert.equal(fmtCash(999), '999');
  assert.equal(fmtCash(1000), '1.0k');
  assert.equal(fmtCash(12500), '12.5k');
  assert.equal(fmtCash(1e6), '1.0M');
  assert.equal(fmtCash(25.4e6), '25.4M');
  assert.equal(fmtCash(1e9), '1.0B');
  assert.equal(fmtCash(1.25e9), '1.3B');
  assert.equal(fmtCash(1e12), '1.0T');
  assert.equal(fmtCash(9.8e12), '9.8T');
  assert.equal(fmtCash(1e15), '1.0Qa');
  assert.equal(fmtCash(999.94e9), '999.9B');
  assert.equal(fmtCash(999.95e9), '1.0T');
  assert.equal(fmtCash(999.95e6), '1.0B');
  assert.equal(fmtCash(999.95e12), '1.0Qa');
  assert.equal(fmtCash(-2500), '-2.5k');
  assert.equal(fmtCash(-2e9), '-2.0B');
  assert.equal(fmtCash(NaN), '0');
  for (const n of [1e6, 1e9, 1e12, 1e15, 9.99e14]) {
    assert.ok(fmtCash(n).length <= 7, fmtCash(n) + ' is too wide for the cash HUD');
  }
});

test('cash, valuation, and leaderboard figures stay tabular and unwrapped', () => {
  assert.match(play, /#cash-hud \{[\s\S]*white-space: nowrap;/);
  assert.match(play, /#cash-val \{ font-variant-numeric: tabular-nums; white-space: nowrap; \}/);
  assert.match(play, /html\.hud #cash-hud \{[\s\S]*max-width: 280px;/);
  assert.match(play, /html\.hud #status-bar \{[\s\S]*max-width: min\(560px, calc\(100vw - 620px\)\);/);
  assert.match(play, /#status-bar \{[\s\S]*font-variant-numeric: tabular-nums;/);
  assert.match(play, /#valuation-chip \{[^}]*font-variant-numeric:tabular-nums/);
  assert.match(board, /if \(typeof fmt === 'function'\) return '\$' \+ fmt\(value\);/);
  assert.doesNotMatch(board, /value < 1e6/);
});
