'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const games = readFileSync(join(root, 'css/games.css'), 'utf8');
const gutter = readFileSync(join(root, 'js/gutterlight.js'), 'utf8');
const crate = readFileSync(join(root, 'js/crateescape.js'), 'utf8');
const tetris = readFileSync(join(root, 'js/tetris.js'), 'utf8');

test('gutterlight laptop HUD shows power and a round card', () => {
  assert.match(html, /id="gutter-power"/);
  assert.match(html, /id="gutter-pause"[^>]*data-key="Esc"/);
  assert.match(gutter, /gutter-power/);
  assert.match(gutter, /<h2>ROUND<\/h2>/);
  assert.match(gutter, /Next hole — drag or Space/);
  assert.match(games, /#gutter-overlay h2/);
});

test('crate escape names the pads and marks a solved board', () => {
  assert.match(html, /id="crate-pads"/);
  assert.match(html, /id="crate-undo"[^>]*data-key="Z"/);
  assert.match(html, /id="crate-restart"[^>]*data-key="R"/);
  assert.match(crate, /crate-pads/);
  assert.match(crate, /<h2>SOLVED<\/h2>/);
  assert.match(crate, /pointermove/);
  assert.match(games, /#view-crateescape \.game-controls button:disabled/);
});

test('tetris laptop keeps the key line off the edge and stamps hold', () => {
  assert.match(html, /HOLD · C/);
  assert.match(html, /id="tetris-pause"[^>]*data-key="Esc"/);
  assert.match(html, /100dvh - 228px/);
  assert.match(tetris, /pauseBtn\.textContent = 'Resume'/);
  assert.match(tetris, /#D5DEEA/);
  assert.match(games, /#view-tetris\.view\.active \{ padding-bottom: 14px; \}/);
});
