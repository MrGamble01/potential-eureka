'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const games = readFileSync(join(root, 'css/games.css'), 'utf8');
const breakout = readFileSync(join(root, 'js/breakout.js'), 'utf8');
const asteroids = readFileSync(join(root, 'js/asteroids.js'), 'utf8');
const connect4 = readFileSync(join(root, 'js/connect4.js'), 'utf8');

test('neon breaker laptop HUD stamps pause and restart and names the start click', () => {
  assert.match(html, /id="breakout-pause"[^>]*data-key="Esc"/);
  assert.match(html, /data-key="R"[^>]*onclick="BreakoutGame.start\(\)"/);
  assert.match(html, /id="breakout-next"/);
  assert.match(html, /<kbd>Space<\/kbd> launch/);
  assert.match(breakout, /Click, Space, or tap to start/);
  assert.match(breakout, /Click or Space to launch/);
  assert.match(breakout, /btn\.textContent = paused \? 'Resume' : 'Pause'/);
  assert.match(breakout, /breakout-high/);
  assert.match(games, /#view-breakout \.game-info strong#breakout-score/);
  assert.match(games, /#view-breakout \.game-info select/);
});

test('vector storm laptop HUD stamps pause and restart and names the start click', () => {
  assert.match(html, /id="asteroids-pause-btn"[^>]*data-key="Esc"/);
  assert.match(html, /data-key="R"[^>]*onclick="AsteroidsGame.start\(\)"/);
  assert.match(html, /id="asteroids-next"/);
  assert.match(html, /<kbd>H<\/kbd> jump/);
  assert.match(asteroids, /Click, Space, or tap to start/);
  assert.match(asteroids, /Clear every rock/);
  assert.match(asteroids, /btn\.textContent = paused \? 'Resume' : 'Pause'/);
  assert.match(asteroids, /asteroids-high/);
  assert.match(asteroids, /asteroids-wing/);
  assert.match(games, /#view-asteroids \.game-info strong#asteroids-score/);
});

test('drop four laptop HUD puts the turn first and names the drop keys', () => {
  const section = html.slice(html.indexOf('id="view-connect4"'), html.indexOf('id="view-minesweeper"'));
  assert.ok(section.indexOf('id="c4-turn"') < section.indexOf('c4-mode-btn'));
  assert.match(html, /data-key="R"[^>]*onclick="ConnectFourGame.newGame\(\)"/);
  assert.match(html, /id="c4-next"/);
  assert.match(html, /<kbd>1<\/kbd>–<kbd>7<\/kbd> drop/);
  assert.match(connect4, /Click a column or press Space/);
  assert.match(connect4, /hoverCol = 3/);
  assert.match(connect4, /connect4-streak/);
  assert.match(connect4, /c4-diff/);
  assert.match(games, /#view-connect4 \.game-info strong#c4-streak/);
  assert.match(games, /#view-connect4 #c4-turn/);
});
