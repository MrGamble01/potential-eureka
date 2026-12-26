'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('five flagships lock live counters and keep a reduced-motion path', () => {
  const isle = read('voxel-garden.html');
  const ash = read('games/ashmarch/ashmarch.css');
  const aow = read('ageofwar/aow.css');
  const vale = read('hearthvale.html');
  const games = read('css/games.css');

  assert.match(isle, /#coins,#lvl,#xpTxt,#day,#qProg/);
  assert.match(isle, /font-variant-numeric:tabular-nums/);
  assert.match(isle, /prefers-reduced-motion:reduce/);
  assert.match(isle, /scale\(0\.97\)/);

  assert.match(ash, /font-variant-numeric: tabular-nums/);
  assert.match(ash, /scale\(0\.97\)/);
  assert.match(ash, /#ash-save/);
  assert.match(ash, /prefers-reduced-motion: reduce/);

  assert.match(aow, /\.aow-spawn-cost/);
  assert.match(aow, /font-variant-numeric: tabular-nums/);
  assert.match(aow, /scale\(0\.97\)/);
  assert.match(aow, /prefers-reduced-motion: reduce/);

  assert.match(vale, /\.btn \.cost/);
  assert.match(vale, /font-variant-numeric: tabular-nums/);
  assert.match(vale, /scale\(0\.97\)/);
  assert.match(vale, /prefers-reduced-motion: reduce/);
  assert.match(vale, /top: 68px/);
  assert.match(vale, /top: 132px/);

  assert.match(games, /#view-crateescape #crate-undo/);
  assert.match(games, /#view-crateescape \.game-info strong/);
  assert.match(games, /font-variant-numeric: tabular-nums/);
  assert.match(games, /#view-crateescape \.game-controls button:active:not\(:disabled\)/);
});

test('voxel isle lifts the phone deckhand off the crop-policy tray', () => {
  const isle = read('voxel-garden.html');
  assert.match(isle, /#mateDock\{bottom:calc\(228px \+ env\(safe-area-inset-bottom\)\)\}/);
});
