const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

const css = readFileSync(join(__dirname, '..', 'css/games.css'), 'utf8');

test('a short landscape phone keeps Snake, Stacker, and Word Cascade tappable', () => {
  const start = css.indexOf('Snake, Stacker, and Word Cascade were still on the short cabinet');
  assert.ok(start > 0);
  const block = css.slice(start, start + 900);
  assert.match(block, /#view-snake \.game-container,\s*#view-stacker \.game-container,\s*#view-wordcascade \.game-container\s*\{[^}]*100dvh - 72px/);
  assert.match(block, /#view-snake \.game-controls button,\s*#view-stacker \.game-controls button,\s*#view-wordcascade \.game-controls button\s*\{[^}]*min-height:\s*44px/);
  assert.match(css, /#view-crateescape \.game-container,\s*#view-gutterlight \.game-container,\s*#view-tetris \.game-container\s*\{[^}]*100dvh - 72px/);
});
