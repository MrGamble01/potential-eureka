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
