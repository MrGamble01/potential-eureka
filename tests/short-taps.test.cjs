const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

const css = readFileSync(join(__dirname, '..', 'css/games.css'), 'utf8');

test('a short landscape phone keeps the remaining cabinet taps at 44px', () => {
  const start = css.indexOf('Vector Defense, Vector Storm, the maze, Memory Matrix');
  assert.ok(start > 0);
  const block = css.slice(start, start + 1400);
  assert.match(block, /#view-vectordefense \.game-container,\s*#view-asteroids \.game-container,\s*#view-maze \.game-container,\s*#view-memorymatrix \.game-container,\s*#view-minesweeper \.game-container,\s*#view-2048 \.game-container,\s*#view-breakout \.game-container,\s*#view-word5 \.game-container\s*\{[^}]*100dvh - 72px/);
  assert.match(block, /#view-2048 \.game-controls button,\s*#view-breakout \.game-controls button,\s*#mines-face\s*\{[^}]*min-height:\s*44px/);
  assert.match(block, /min-width:\s*44px/);
  assert.match(css, /#view-crateescape \.game-container,\s*#view-gutterlight \.game-container,\s*#view-tetris \.game-container\s*\{[^}]*100dvh - 72px/);
});
