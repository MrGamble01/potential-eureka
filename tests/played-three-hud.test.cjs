'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const pmHtml = readFileSync(join(root, 'games/pm-date/index.html'), 'utf8');
const pmCss = readFileSync(join(root, 'games/pm-date/pm-date.css'), 'utf8');
const pmJs = readFileSync(join(root, 'games/pm-date/pm-date.js'), 'utf8');
const games = readFileSync(join(root, 'css/games.css'), 'utf8');
const tetris = readFileSync(join(root, 'js/tetris.js'), 'utf8');
const gutter = readFileSync(join(root, 'js/gutterlight.js'), 'utf8');

test('churn and yearn names the next tap on a phone and keeps the save key', () => {
  assert.match(pmHtml, /how-coarse/);
  assert.match(pmHtml, /Tap Start\. Tap the line to skip or continue/);
  assert.match(pmCss, /\.how-coarse \{ display: none; \}/);
  assert.match(pmJs, /Tap to skip the line/);
  assert.match(pmJs, /Tap a line/);
  assert.match(pmJs, /1 starts over/);
  assert.match(pmJs, /Click or Space to skip the line/);
  assert.match(pmJs, /pmdate-v1/);
});

test('tetris starts from a laptop click and still says tap on a phone', () => {
  assert.match(tetris, /Click, or press R or Space to start/);
  assert.match(tetris, /e\.pointerType !== 'mouse'/);
  assert.match(tetris, /Tap to start/);
  assert.match(tetris, /if \(!running\) start\(\)/);
});

test('gutterlight packs the phone green and lets the tablet board grow', () => {
  assert.match(games, /#view-gutterlight \.canvas-wrapper \{\s*flex: 0 0 auto;/);
  assert.match(games, /#gutter-canvas \{\s*width: min\(100%, calc\(\(100dvh - 280px\) \* 640 \/ 360\)\) !important;/);
  assert.match(gutter, /Tap the card, or New Round/);
  assert.match(gutter, /Next hole — drag or Space/);
  assert.match(gutter, /gutter-best/);
});

test('played three lock tabular counters, a solid primary CTA, and press feedback', () => {
  assert.match(pmCss, /\.meter-num \{[\s\S]*font-variant-numeric: tabular-nums;/);
  assert.match(pmCss, /\.choice:active \{\s*transform: scale\(0\.97\);/);
  assert.match(pmCss, /\.primary:active, \.secondary:active, \.back:active, \.ghost:active \{\s*transform: scale\(0\.97\);/);
  assert.match(pmCss, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(games, /#view-tetris \.tetris-panel-value,\s*#view-gutterlight \.game-info,\s*#view-gutterlight \.game-info strong \{\s*font-variant-numeric: tabular-nums;/);
  assert.match(games, /#view-tetris \.game-controls button\.primary \{\s*background: #6c63ff;/);
  assert.match(games, /#view-gutterlight \.game-controls button\.primary \{\s*background: #f2c14e;/);
  assert.match(games, /#view-tetris \.game-controls button:active,\s*#view-gutterlight \.game-controls button:active,/);
  assert.match(games, /transform: scale\(0\.97\);/);
  assert.match(games, /@media \(prefers-reduced-motion: reduce\) \{\s*#view-tetris \.game-controls button,/);
  assert.match(tetris, /prefers-reduced-motion: reduce/);
  assert.match(gutter, /prefers-reduced-motion: reduce/);
});
