'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const isle = readFileSync(join(root, 'voxel-garden.html'), 'utf8');
const ash = readFileSync(join(root, 'games/ashmarch/ashmarch.css'), 'utf8');
const ashJs = readFileSync(join(root, 'games/ashmarch/ashmarch.js'), 'utf8');

test('voxel isle parks the garden goal under the laptop sound card', () => {
  assert.match(isle, /audioBox&&audioBox\.height\?audioBox\.bottom:0/);
  assert.match(isle, /id="qKeys"/);
  assert.match(isle, /#vox-audio\{[\s\S]*pointer-events:auto/);
});

test('ashmarch keeps the party strip from collapsing and starts a turn at the passage', () => {
  assert.match(ash, /\.party-strip\s*\{[^}]*flex:\s*0 0 auto/);
  assert.match(ash, /\.party-strip\s*\{[^}]*min-height:\s*64px/);
  assert.match(ash, /max-height:\s*820px/);
  assert.match(ashJs, /narration\.scrollIntoView\(\{\s*block:\s*"start"/);
  assert.match(ashJs, /1–5 choose/);
  assert.match(isle, /#saveFlag\{bottom:calc\(228px/);
  assert.match(ashJs, /class="choice-key"/);
});

test('voxel isle keeps opening notices off the island and ashmarch drops the duplicate party strip', () => {
  assert.match(isle, /left:112px;right:auto;transform:none/);
  assert.match(isle, /#vox-tray\{flex-direction:row/);
  assert.doesNotMatch(isle, /came up with the isle/);
  assert.match(ash, /\.play \.party-strip \{ display: none; \}/);
  assert.match(ashJs, /tabletPlate/);
});

test('voxel isle keeps the iPad garden goal off the island and the phone rail to two rows', () => {
  assert.match(isle, /left:auto;right:10px;\s*width:min\(250px,42vw\)/);
  assert.match(isle, /#back \.lbl\{display:none\}/);
  assert.match(isle, /audioBox&&audioBox\.height\?audioBox\.bottom:0/);
});

test('ashmarch keeps a readable 1280 passage, a filled motive, and hides the keyboard hint on touch', () => {
  assert.match(ash, /max-height:\s*820px[\s\S]*min-height:\s*292px/);
  assert.match(ash, /max-height:\s*min\(328px,\s*calc\(100dvh - 456px\)\)/);
  assert.match(ash, /max-height:\s*940px[\s\S]*min-height:\s*280px/);
  assert.match(ash, /min-height:\s*1041px[\s\S]*min-height:\s*300px/);
  assert.match(ash, /@media \(hover: none\) and \(pointer: coarse\) \{\s*\.composer-row \.fine \{ display: none; \}/);
  assert.match(ashJs, /state\.motive \|\| book\.motivePlaceholder/);
  assert.match(isle, /bottom:calc\(236px \+ env\(safe-area-inset-bottom\)\)/);
});
