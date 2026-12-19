'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const pmHtml = readFileSync(join(root, 'games/pm-date/index.html'), 'utf8');
const pmCss = readFileSync(join(root, 'games/pm-date/pm-date.css'), 'utf8');
const pmJs = readFileSync(join(root, 'games/pm-date/pm-date.js'), 'utf8');
const ledgerHtml = readFileSync(join(root, 'games/ledger/index.html'), 'utf8');
const ledgerCss = readFileSync(join(root, 'games/ledger/ledger.css'), 'utf8');
const ledgerJs = readFileSync(join(root, 'games/ledger/ledger.js'), 'utf8');
const hub = readFileSync(join(root, 'index.html'), 'utf8');
const games = readFileSync(join(root, 'css/games.css'), 'utf8');
const cascade = readFileSync(join(root, 'js/wordcascade.js'), 'utf8');

test('churn and yearn shows the meter figure, key stamps, and a laptop hint line', () => {
  assert.match(pmHtml, /id="meter-num"/);
  assert.match(pmHtml, /id="restart"[^>]*data-key="Esc"/);
  assert.match(pmHtml, /id="lap-keys"/);
  assert.match(pmHtml, /<kbd>Space<\/kbd>/);
  assert.match(pmCss, /\.lap-keys \{ display: flex; \}/);
  assert.match(pmCss, /\.portrait-name:empty \{ display: none; \}/);
  assert.match(pmJs, /meterNum\.textContent/);
  assert.match(pmJs, /Click or Space to skip the line/);
  assert.match(pmJs, /e\.key === 'Escape'/);
  assert.match(pmJs, /pmdate-v1/);
});

test('the ledger stamps pause, lay low, and restart and marks empty legs', () => {
  assert.match(ledgerHtml, /id="pause"[^>]*data-key="Esc"/);
  assert.match(ledgerHtml, /id="laylow"[^>]*data-key="L"/);
  assert.match(ledgerHtml, /id="restart"[^>]*data-key="R"/);
  assert.match(ledgerHtml, /id="lap-keys"/);
  assert.match(ledgerCss, /\.leg\.needs/);
  assert.match(ledgerCss, /grid-template-columns: minmax\(0, 1fr\) 280px/);
  assert.match(ledgerJs, /classList\.toggle\('needs'/);
  assert.match(ledgerJs, /e\.key === 'l' \|\| e\.key === 'L'/);
  assert.match(ledgerJs, /ledger-v1/);
  assert.match(ledgerJs, /Staff both legs/);
});

test('word cascade keeps the laptop key line and stamps pause and restart', () => {
  assert.match(hub, /id="wc-pause"[^>]*data-key="Esc"/);
  assert.match(hub, /id="wc-restart"[^>]*data-key="R"/);
  assert.match(hub, /<kbd>Space<\/kbd> hard-drop/);
  assert.match(games, /#view-wordcascade \.game-info strong#wc-score/);
  assert.match(games, /#wc-overlay h2/);
  assert.match(cascade, /TOPPED OUT/);
  assert.match(cascade, /Esc or P to resume/);
  assert.match(cascade, /cascade-best/);
});
