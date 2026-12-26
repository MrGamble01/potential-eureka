'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const games = readFileSync(join(root, 'css/games.css'), 'utf8');
const g2048 = readFileSync(join(root, 'js/game2048.js'), 'utf8');
const mines = readFileSync(join(root, 'js/minesweeper.js'), 'utf8');
const breakout = readFileSync(join(root, 'js/breakout.js'), 'utf8');
const asteroids = readFileSync(join(root, 'js/asteroids.js'), 'utf8');
const connect4 = readFileSync(join(root, 'js/connect4.js'), 'utf8');
const word5 = readFileSync(join(root, 'js/word5.js'), 'utf8');

test('remaining catalogue games lock live counters, press feedback, and a reduced-motion path', () => {
  assert.match(games, /#view-2048 \.game-info strong,\s*#view-minesweeper \.game-info strong,\s*#view-breakout \.game-info strong,\s*#view-asteroids \.game-info strong,\s*#view-connect4 \.game-info strong,\s*#view-word5 \.game-info strong,/);
  assert.match(games, /font-variant-numeric: tabular-nums;/);
  assert.match(games, /#view-2048 \.game-controls button:active:not\(:disabled\),/);
  assert.match(games, /transform: scale\(0\.97\);/);
  assert.match(games, /@media \(prefers-reduced-motion: reduce\) \{\s*#view-2048 \.game-controls button,/);
  assert.match(games, /#view-2048 \.game-controls button\.primary,\s*#mines-face \{\s*background: #f2c14e;/);
  assert.match(games, /#view-breakout \.game-controls button\.primary \{\s*background: #22d3ee;/);
  assert.match(games, /#view-asteroids \.game-controls button\.primary \{\s*background: #a78bfa;/);
  assert.match(games, /#view-connect4 \.game-controls button\.primary \{\s*background: #58a6ff;/);
  assert.match(games, /#view-word5 \.game-info button\.primary,\s*#view-maze \.game-controls button\.primary \{\s*background: #3fb950;/);
});

test('remaining catalogue games paint one primary CTA from idle, pause, undo, and restart', () => {
  assert.match(g2048, /startBtn\.classList\.toggle\('primary', idle \|\| !canUndo\)/);
  assert.match(g2048, /undoBtn\.classList\.toggle\('primary', canUndo\)/);
  assert.match(breakout, /restart\.classList\.toggle\('primary', idle\)/);
  assert.match(breakout, /pauseBtn\.classList\.toggle\('primary', !!paused && !idle\)/);
  assert.match(asteroids, /restart\.classList\.toggle\('primary', idle\)/);
  assert.match(asteroids, /pauseBtn\.classList\.toggle\('primary', !!paused && !idle\)/);
  assert.match(word5, /neu\.classList\.toggle\('primary', state === 'won' \|\| state === 'lost'\)/);
  assert.match(mines, /btn\.classList\.toggle\('active', btn\.dataset\.diff === diff\)/);
  assert.match(connect4, /btn\.classList\.toggle\('active', btn\.dataset\.mode === mode\)/);
});
