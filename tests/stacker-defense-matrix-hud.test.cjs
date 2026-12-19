'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const games = readFileSync(join(root, 'css/games.css'), 'utf8');
const stacker = readFileSync(join(root, 'js/stacker.js'), 'utf8');
const defense = readFileSync(join(root, 'js/vectordefense.js'), 'utf8');
const matrix = readFileSync(join(root, 'js/memorymatrix.js'), 'utf8');

test('stacker laptop HUD stamps pause and restart and names the drop', () => {
  assert.match(html, /id="stacker-pause"[^>]*data-key="Esc"/);
  assert.match(html, /data-key="R"[^>]*onclick="StackerGame.restart\(\)"/);
  assert.match(html, /id="stacker-next"/);
  assert.match(html, /<kbd>Space<\/kbd> or <kbd>↓<\/kbd> drop/);
  assert.match(stacker, /Click, Space, or tap to stack/);
  assert.match(stacker, /Drop the slider on the tower/);
  assert.match(stacker, /Click or Space to build again/);
  assert.match(stacker, /Esc or P to resume/);
  assert.match(stacker, /stacker-best/);
  assert.match(games, /#view-stacker \.game-info strong#stacker-best/);
});

test('vector defense laptop HUD stamps turrets, pause, and restart', () => {
  assert.match(html, /id="vd-pulse-btn"[^>]*data-key="1"/);
  assert.match(html, /id="vd-rail-btn"[^>]*data-key="2"/);
  assert.match(html, /id="vd-pause-btn"[^>]*data-key="Esc"/);
  assert.match(html, /data-key="R"[^>]*onclick="VectorDefenseGame.restart\(\)"/);
  assert.match(html, /id="vd-next"/);
  assert.match(html, /Hold ten waves with one of your ten lives/);
  assert.match(html, /Space, &darr; or click drops/);
  assert.match(defense, /Click, Space, or tap to defend the grid/);
  assert.match(defense, /Click a pad to build, then Space to launch/);
  assert.match(defense, /btn\.textContent = paused \? 'Resume' : 'Pause'/);
  assert.match(defense, /vector-best/);
  assert.match(defense, /vector-spotter/);
  assert.match(games, /#view-vectordefense \.game-info strong#vd-cash/);
  assert.match(games, /#view-vectordefense \.game-controls select/);
  assert.match(games, /background-color: #161b22/);
});

test('memory matrix laptop HUD stamps new game and names the next pad', () => {
  assert.match(html, /data-key="R"[^>]*onclick="MemoryMatrixGame.start\(\)"/);
  assert.match(html, /id="mm-next"/);
  assert.match(html, /<kbd>1<\/kbd>–<kbd>9<\/kbd> press pads/);
  assert.match(html, /click the pads, or keys 1-9 in reading order/);
  assert.match(matrix, /Click, Space, or tap to start/);
  assert.match(matrix, /Watch the pattern/);
  assert.match(matrix, /Repeat the pattern/);
  assert.match(matrix, /Click or R to try again/);
  assert.match(matrix, /matrix-best/);
  assert.match(matrix, /matrix-lark/);
  assert.match(games, /#view-memorymatrix \.game-info strong#mm-best/);
  assert.match(games, /#view-memorymatrix \.game-info select/);
});
