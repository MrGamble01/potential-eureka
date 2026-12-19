'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const games = readFileSync(join(root, 'css/games.css'), 'utf8');
const word5 = readFileSync(join(root, 'js/word5.js'), 'utf8');
const cycles = readFileSync(join(root, 'js/lightcycles.js'), 'utf8');
const pong = readFileSync(join(root, 'js/pong.js'), 'utf8');

test('word five laptop HUD darkens Quill, stamps New Word, and names the next guess', () => {
  assert.match(html, /id="word5-new"[^>]*data-key="N"/);
  assert.match(html, /id="word5-next"/);
  assert.match(html, /<kbd>Enter<\/kbd> guess/);
  assert.match(html, /<kbd>Backspace<\/kbd> delete/);
  assert.match(word5, /Type a five-letter word/);
  assert.match(word5, /Press Enter to guess/);
  assert.match(word5, /Enter, N, or R deals a new word/);
  assert.match(word5, /word5-streak/);
  assert.match(word5, /word5-rival/);
  assert.match(games, /#view-word5 \.game-info strong#word5-streak/);
  assert.match(games, /#view-word5 \.game-info select/);
  assert.match(games, /background-color: #161b22/);
});

test('light cycles laptop HUD stamps pause and restart and names the start click', () => {
  assert.match(html, /id="cycles-pause"[^>]*data-key="Esc"/);
  assert.match(html, /data-key="R"[^>]*onclick="LightCyclesGame.restart\(\)"/);
  assert.match(html, /id="cycles-next"/);
  assert.match(html, /<kbd>WASD<\/kbd> or <kbd>Arrows<\/kbd> steer/);
  assert.match(cycles, /Click, Space, or tap to ride/);
  assert.match(cycles, /Trap the rival in your trail/);
  assert.match(cycles, /btn\.textContent = paused \? 'Resume' : 'Pause'/);
  assert.match(cycles, /cycles-streak/);
  assert.match(games, /#view-lightcycles \.game-info strong#cycles-streak/);
});

test('pong laptop HUD stamps pause and restart and names the serve click', () => {
  assert.match(html, /id="pong-pause"[^>]*data-key="Esc"/);
  assert.match(html, /data-key="R"[^>]*onclick="PongGame.restart\(\)"/);
  assert.match(html, /id="pong-next"/);
  assert.match(html, /<kbd>Space<\/kbd> serve/);
  assert.match(pong, /Click, Space, or tap to serve/);
  assert.match(pong, /Move the mouse on your half/);
  assert.match(pong, /btn\.textContent = paused \? 'Resume' : 'Pause'/);
  assert.match(pong, /pong-streak/);
  assert.match(games, /#view-pong \.game-info strong#pong-streak/);
});
