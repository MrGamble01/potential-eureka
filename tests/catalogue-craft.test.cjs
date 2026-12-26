'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const games = readFileSync(join(root, 'css/games.css'), 'utf8');
const defense = readFileSync(join(root, 'js/vectordefense.js'), 'utf8');
const matrix = readFileSync(join(root, 'js/memorymatrix.js'), 'utf8');
const life = readFileSync(join(root, 'js/life.js'), 'utf8');
const inkflip = readFileSync(join(root, 'js/inkflip.js'), 'utf8');
const ledgerCss = readFileSync(join(root, 'games/ledger/ledger.css'), 'utf8');
const ledgerJs = readFileSync(join(root, 'games/ledger/ledger.js'), 'utf8');

test('catalogue five lock live counters, press feedback, and a reduced-motion path', () => {
  assert.match(games, /#view-vectordefense \.game-info strong,\s*#view-memorymatrix \.game-info strong,\s*#view-life \.game-info strong,\s*#view-inkflip \.game-info strong,/);
  assert.match(games, /font-variant-numeric: tabular-nums;/);
  assert.match(games, /#view-vectordefense \.game-controls button:active,/);
  assert.match(games, /transform: scale\(0\.97\);/);
  assert.match(games, /@media \(prefers-reduced-motion: reduce\) \{\s*#view-vectordefense \.game-controls button,/);
  assert.match(games, /#view-vectordefense \.game-controls button\.primary \{\s*background: #22d3ee;/);
  assert.match(games, /#view-memorymatrix \.game-controls button\.primary \{\s*background: #6c63ff;/);
  assert.match(games, /#view-life \.game-controls button\.primary \{\s*background: #3fb950;/);
  assert.match(games, /#view-inkflip \.game-controls button\.primary \{\s*background: #f2c14e;/);
});

test('catalogue five paint one primary CTA from idle, pause, and restart', () => {
  assert.match(defense, /restart\.classList\.toggle\('primary', idle\)/);
  assert.match(defense, /pauseBtn\.classList\.toggle\('primary', !!paused && !idle\)/);
  assert.match(matrix, /startBtn\.classList\.toggle\('primary', idle\)/);
  assert.match(life, /btn\.classList\.add\('primary'\)/);
  assert.match(inkflip, /startBtn\.classList\.toggle\('primary', !!over\)/);
  assert.match(inkflip, /pauseBtn\.classList\.toggle\('primary', !!paused && !over\)/);
});

test('the ledger locks crate counts and makes Resume the paused CTA', () => {
  assert.match(ledgerCss, /\.node strong \{[\s\S]*font-variant-numeric: tabular-nums;/);
  assert.match(ledgerCss, /\.tools button\.primary \{/);
  assert.match(ledgerCss, /transform: scale\(0\.97\);/);
  assert.match(ledgerCss, /prefers-reduced-motion: reduce/);
  assert.match(ledgerJs, /pause\.classList\.toggle\('primary', !!state\.paused\)/);
});
