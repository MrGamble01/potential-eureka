'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const aowCss = readFileSync(join(root, 'ageofwar/aow.css'), 'utf8');
const aowHtml = readFileSync(join(root, 'ageofwar/index.html'), 'utf8');
const aowJs = readFileSync(join(root, 'ageofwar/ageofwar.js'), 'utf8');
const vale = readFileSync(join(root, 'hearthvale.html'), 'utf8');

test('age of war keeps a one-row desktop HUD and laptop order keys', () => {
  assert.match(aowCss, /@media \(min-width: 1101px\)/);
  assert.match(aowCss, /\.aow-topbar \{[^}]*flex-wrap:\s*nowrap/);
  assert.match(aowHtml, /id="aow-ageup-btn"[^>]*data-key="Q"/);
  assert.match(aowHtml, /id="aow-special-btn"[^>]*data-key="Space"/);
  assert.match(aowHtml, /id="aow-hero-btn"[^>]*data-key="H"/);
  assert.match(aowHtml, /id="aow-pause-btn"[^>]*data-key="P"/);
  assert.match(aowCss, /content:\s*attr\(data-key\)/);
  assert.match(aowCss, /\.aow-action:disabled \{ opacity: 0\.68;/);
  assert.match(aowJs, /Math\.min\(WIDTH - half - 6, x \+ w \/ 2\)/);
});

test('age of war iPad orders keep the word without the icon', () => {
  const ipad = aowCss.slice(aowCss.indexOf('iPad mini portrait is wide enough'));
  assert.match(ipad, /\.aow-action-ico \{ display: none; \}/);
});

test('hearthvale laptop keeps a key line and numbered build cards', () => {
  assert.match(vale, /id="hint"/);
  assert.match(vale, /WASD/);
  assert.match(vale, /#hint\.keys/);
  assert.match(vale, /classList\.add\('keys'\)/);
  assert.match(vale, /<span class="hk">/);
  assert.match(vale, /#goals \{\s*position: fixed; left: 12px; top: 68px;/);
  assert.match(vale, /#goals \{ top: auto; bottom: 156px;/);
});

test('age of war tucks an empty queue and hearthvale parks opening sparks', () => {
  assert.match(aowCss, /\.aow-train-row\.is-empty/);
  assert.match(aowCss, /\.aow-train-row\.is-empty \.aow-train-dot/);
  assert.match(aowJs, /classList\.toggle\('is-empty'/);
  assert.match(aowCss, /iPad mini portrait \(768×1024\) kept a four-row HUD/);
  assert.match(vale, /#spark-toast/);
  assert.match(vale, /right: 56px/);
  assert.match(vale, /white-space: nowrap/);
});

test('age of war paints phone keep HP in CSS pixels so the digits stay square', () => {
  assert.match(aowJs, /Paint them in CSS pixels so the digits stay square/);
  assert.match(aowJs, /ctx\.setTransform\(px, 0, 0, px, 0, 0\)/);
  assert.match(aowJs, /700 11px JetBrains Mono/);
});

test('age of war tap coach and hearthvale tap placement stay clear of leftover chrome', () => {
  assert.match(aowJs, /Tap Clubman\. Your castle is on the left/);
  assert.match(aowJs, /Tap the gold coins enemies drop/);
  assert.match(aowCss, /@media \(min-width: 1101px\)[\s\S]*\.aow-battle-strip \{ display: none; \}/);
  assert.match(vale, /green box, then tap/);
  assert.match(vale, /valeTouch\(\) \? 'Tap' : 'Click'/);
  assert.match(vale, /#goals \{ top: auto; bottom: 156px; left: 8px; width: 260px; \}/);
  assert.match(vale, /html\.hud-b\[data-game="hearthvale"\] #toasts \{ bottom: 260px; \}/);
  assert.match(vale, /html\.hud-b\[data-game="hearthvale"\] #toasts \{ bottom: 252px; \}/);
  assert.match(vale, /#goals \{ width: 320px; \}/);
  assert.match(vale, /node\.textContent === msg/);
  assert.match(vale, /top: 230px !important/);
});
