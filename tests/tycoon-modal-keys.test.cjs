const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');
const board = readFileSync(join(__dirname, '..', 'tycoon/leaderboard-ui.js'), 'utf8');

test('Escape and backdrop close browsing dialogs, including annex and fire', () => {
  assert.match(play, /\/\/ Escape dismisses browsing modals; Board Meeting requires a decision or timeout\./);
  assert.match(play, /closeAnnex\(\);/);
  assert.match(play, /if \(e\.target === document\.getElementById\('annex-modal'\)\) closeAnnex\(\);/);
  assert.match(play, /if \(e\.target === document\.getElementById\('fire-modal'\)\) closeFireModal\(\);/);
  assert.match(play, /if \(fireOpen && \(k === 'escape'/);
  assert.match(play, /if \(focused && focused\.id === 'fire-confirm'\) confirmFire\(\);/);
  assert.match(play, /else closeFireModal\(\);/);
  assert.match(play, /helpModalEl\.addEventListener\('click', e => \{ if \(e\.target === helpModalEl\) helpModalEl\.classList\.remove\('open'\); \}\);/);
  assert.match(play, /dashModalEl\.addEventListener\('click', e => \{ if \(e\.target === dashModalEl\) dashModalEl\.classList\.remove\('open'\); \}\);/);
  assert.match(board, /if \(event\.target === modal\) close\(\);/);
  assert.match(board, /if \(event\.key === 'Escape'\) \{/);
});

test('dialogs trap focus and hand it back to the opener', () => {
  assert.match(play, /function trapModalFocus\(el\)/);
  assert.match(play, /if \(opener && document\.contains\(opener\) && opener !== document\.body\) opener\.focus\(\);/);
  assert.match(play, /'annex-modal', 'partner-modal', 'offline-modal'/);
  assert.match(board, /if \(opener && document\.contains\(opener\) && opener !== document\.body\) opener\.focus\(\);/);
  assert.match(board, /if \(event\.key === 'Tab'\)/);
  assert.match(board, /if \(typing\) event\.stopPropagation\(\);/);
});

test('the first-minute card yields the office loop so the start button stays clickable', () => {
  assert.match(play, /if \(welcome && welcome\.classList\.contains\('open'\)\)/);
  assert.match(play, /if \(loop\.welcomePainted\) return;/);
});

test('laptop dialogs keep a close control on screen and buttons show keyboard focus', () => {
  assert.match(play, /\.win-panel \{[\s\S]*max-height: calc\(100dvh - 32px\);/);
  assert.match(play, /#help-modal \.ach-panel \{[\s\S]*max-height: calc\(100dvh - 32px\);/);
  assert.match(play, /button:focus-visible, a:focus-visible, \[tabindex="0"\]:focus-visible/);
  assert.match(play, /transform: scale\(0\.97\);/);
  assert.match(play, /prefers-reduced-motion: reduce/);
  assert.match(board, /#tycoon-lb-modal button:focus-visible/);
  assert.match(board, /button:active\{transform:scale\(0\.97\)\}/);
});
