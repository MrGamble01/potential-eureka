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
  assert.match(html, /HOLD<span class="hold-key"> · C<\/span>/);
  assert.match(html, /id="tetris-pause"[^>]*data-key="Esc"/);
  assert.match(html, /100dvh - 228px/);
  assert.match(tetris, /pauseBtn\.textContent = paused \? 'Resume' : 'Pause'/);
  assert.match(tetris, /#D5DEEA/);
  assert.match(games, /#view-tetris\.view\.active \{ padding-bottom: 14px; \}/);
});

test('the three quick games pare leftover duplicate hints', () => {
  assert.match(html, /id="gutter-best-stat" hidden/);
  assert.match(html, /id="crate-par-stat" hidden/);
  assert.match(html, /Drag from the ball to putt/);
  assert.match(html, /Swipe, arrows, or WASD to move/);
  assert.match(html, /Tap, swipe, or arrows to play/);
  assert.match(html, /<kbd>Z<\/kbd> turns back/);
  assert.doesNotMatch(html, /<span><kbd>Esc<\/kbd> pause<\/span><span><kbd>R<\/kbd> restart hole<\/span>/);
  assert.match(gutter, /laptopHud\(\)/);
  assert.match(gutter, /Drag from the ball to putt/);
  assert.match(crate, /crate-par-stat/);
  assert.match(tetris, /Tap to start/);
  assert.match(tetris, /pauseBtn\.disabled = !running \|\| gameOver/);
  assert.match(games, /#view-tetris \.hold-key \{ display: none; \}/);
  assert.match(games, /max-height: min\(560px, calc\(100dvh - 340px\)\)/);
});

test('crate escape grows the iPad board and parks the spark pill off the title', () => {
  assert.match(games, /body:has\(#view-crateescape\.view\.active\) #spark-toast/);
  assert.match(games, /#crate-canvas \{\s*width: min\(640px, 86vw, calc\(\(100dvh - 280px\) \* 480 \/ 420\)\) !important/);
  assert.match(games, /@media \(max-width: 700px\) \{\s*body:has\(#view-crateescape\.view\.active\) #spark-toast \{\s*bottom: 96px;/);
});
