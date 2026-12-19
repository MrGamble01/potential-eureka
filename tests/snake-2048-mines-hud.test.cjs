'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const games = readFileSync(join(root, 'css/games.css'), 'utf8');
const snake = readFileSync(join(root, 'js/snake.js'), 'utf8');
const g2048 = readFileSync(join(root, 'js/game2048.js'), 'utf8');
const mines = readFileSync(join(root, 'js/minesweeper.js'), 'utf8');

test('snake laptop HUD stamps pause and restart and names the start click', () => {
  assert.match(html, /id="snake-pause"[^>]*data-key="Esc"/);
  assert.match(html, /data-key="R"[^>]*onclick="SnakeGame.start\(\)"/);
  assert.match(html, /<kbd>Esc<\/kbd> or <kbd>P<\/kbd> pause/);
  assert.match(html, /id="snake-next"/);
  assert.match(snake, /Press an arrow, Space, or click to start/);
  assert.match(snake, /Steer to the food/);
  assert.match(snake, /btn\.textContent = paused \? 'Resume' : 'Pause'/);
  assert.match(snake, /canvas\.addEventListener\('click'/);
  assert.match(snake, /snake-high/);
  assert.match(games, /#view-snake \.game-info strong#snake-score/);
});

test('2048 laptop HUD darkens the coach menu and starts on the first arrow', () => {
  assert.match(html, /id="g2048-undo-btn"[^>]*data-key="Z"/);
  assert.match(html, /data-key="R"[^>]*onclick="Game2048.start\(\)"/);
  assert.match(html, /<kbd>Z<\/kbd> undo/);
  assert.match(g2048, /Tap or press an arrow to start/);
  assert.match(g2048, /if \(!running && !over\) newGame\(true\)/);
  assert.match(g2048, /tap to play again/);
  assert.match(g2048, /g2048-best/);
  assert.match(games, /#view-2048 \.game-info select/);
  assert.match(games, /#view-2048 \.game-controls button:disabled/);
});

test('minefield laptop HUD stamps difficulty, grows the face, and names the first click', () => {
  assert.match(html, /data-diff="beginner"[^>]*data-key="1"/);
  assert.match(html, /data-diff="intermediate"[^>]*data-key="2"/);
  assert.match(html, /data-diff="expert"[^>]*data-key="3"/);
  assert.match(html, /id="mines-face"[^>]*data-key="R"/);
  assert.match(html, /<kbd>F<\/kbd> flag/);
  assert.match(html, /Click a square to start/);
  assert.match(mines, /Click a square to start/);
  assert.match(mines, /Click to reveal/);
  assert.match(mines, /e\.key === '1'/);
  assert.match(mines, /mines-best-/);
  assert.match(games, /#mines-face \{/);
  assert.match(games, /min-height: 44px/);
});
