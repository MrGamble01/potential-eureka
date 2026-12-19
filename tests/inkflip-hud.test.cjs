'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const games = readFileSync(join(root, 'css/games.css'), 'utf8');
const inkflip = readFileSync(join(root, 'js/inkflip.js'), 'utf8');

test('inkflip laptop HUD stamps pause and restart and names the next square', () => {
  assert.match(html, /id="inkflip-pause"[^>]*data-key="Esc"/);
  assert.match(html, /data-key="R"[^>]*onclick="InkflipGame.restart\(\)"/);
  assert.match(html, /id="inkflip-next"/);
  assert.match(html, /<kbd>Enter<\/kbd> or <kbd>Space<\/kbd> place/);
  assert.match(html, /<kbd>Arrows<\/kbd> or <kbd>WASD<\/kbd> move/);
  assert.match(inkflip, /Place a dark disc on a gold square/);
  assert.match(inkflip, /House is thinking/);
  assert.match(inkflip, /Click the card or press R for a new table/);
  assert.match(inkflip, /Esc or P resumes/);
  assert.match(inkflip, /inkflip-best/);
  assert.match(inkflip, /btn\.textContent = paused \? 'Resume' : 'Pause'/);
  assert.match(games, /#view-inkflip \.game-info strong#inkflip-you/);
  assert.match(games, /#view-inkflip \.game-info strong#inkflip-best/);
  assert.match(games, /#inkflip-next/);
});
