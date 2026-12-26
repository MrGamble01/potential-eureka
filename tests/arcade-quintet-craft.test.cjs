'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const games = readFileSync(join(root, 'css/games.css'), 'utf8');
const snake = readFileSync(join(root, 'js/snake.js'), 'utf8');
const cycles = readFileSync(join(root, 'js/lightcycles.js'), 'utf8');
const pong = readFileSync(join(root, 'js/pong.js'), 'utf8');
const stacker = readFileSync(join(root, 'js/stacker.js'), 'utf8');
const cascade = readFileSync(join(root, 'js/wordcascade.js'), 'utf8');

test('arcade quintet locks live counters, press feedback, and a reduced-motion path', () => {
  assert.match(games, /#view-wordcascade \.game-info strong,\s*#view-lightcycles \.game-info strong,\s*#view-pong \.game-info strong,\s*#view-snake \.game-info strong,\s*#view-stacker \.game-info strong \{\s*font-variant-numeric: tabular-nums;/);
  assert.match(games, /#view-wordcascade \.game-controls button:active,/);
  assert.match(games, /transform: scale\(0\.97\);/);
  assert.match(games, /@media \(prefers-reduced-motion: reduce\) \{\s*#view-wordcascade \.game-controls button,/);
  assert.match(games, /#view-wordcascade \.game-controls button\.primary \{\s*background: #3fb950;/);
  assert.match(games, /#view-lightcycles \.game-controls button\.primary \{\s*background: #22d3ee;/);
  assert.match(games, /#view-pong \.game-controls button\.primary \{\s*background: #58a6ff;/);
  assert.match(games, /#view-snake \.game-controls button\.primary \{\s*background: #6c63ff;/);
  assert.match(games, /#view-stacker \.game-controls button\.primary \{\s*background: #f2c14e;/);
});

test('arcade quintet paints one primary CTA from idle, pause, and restart', () => {
  assert.match(snake, /startBtn\.classList\.toggle\('primary', idle\)/);
  assert.match(snake, /pauseBtn\.classList\.toggle\('primary', !!paused\)/);
  assert.match(cycles, /restart\.classList\.toggle\('primary', idle\)/);
  assert.match(pong, /restart\.classList\.toggle\('primary', idle\)/);
  assert.match(stacker, /restart\.classList\.toggle\('primary', idle\)/);
  assert.match(cascade, /restart\.classList\.toggle\('primary', idle\)/);
  assert.match(cascade, /getElementById\('wc-restart'\)/);
});
