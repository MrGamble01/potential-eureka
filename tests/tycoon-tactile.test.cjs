const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

test('the desk hire reads as the primary action and live numbers stay tabular', () => {
  const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');
  assert.match(play, /html\.hud #hire-btn\.can-afford:not\(:disabled\) \{/);
  assert.match(play, /background: #238636;/);
  assert.match(play, /font-variant-numeric: tabular-nums;/);
  assert.match(play, /#emp-count,/);
  assert.match(play, /#payroll-line,/);
  assert.match(play, /#morale-readout,/);
  assert.match(play, /#board-timer,/);
  assert.match(play, /#session-chip,/);
  assert.match(play, /cubic-bezier\(0\.23, 1, 0\.32, 1\)/);
  assert.match(play, /transform: scale\(0\.97\);/);
  assert.match(play, /prefers-reduced-motion: reduce/);
  assert.match(play, /startup-tycoon-v7/);
  assert.doesNotMatch(play, /Hostile takeover/);
});

test('cash tips park off the metrics card and sibling tips skip the first delay', () => {
  const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');
  assert.match(play, /#ui-tooltip\.tip-rail/);
  assert.match(play, /activeTarget\.closest\('#cash-hud, #metrics-hud, #office-tray'\)/);
  assert.match(play, /railRect\.left - tipW - 12/);
  assert.match(play, /const instant = tipVisible \|\| \(Date\.now\(\) - lastShownAt < 420\)/);
  assert.match(play, /instant \? 0 : 220/);
  assert.match(play, /--tip-ox/);
});

test('toasts fade out instead of vanishing over the office', () => {
  const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');
  assert.match(play, /function dismissToast\(el\)/);
  assert.match(play, /toast-leave/);
  assert.match(play, /\.toast:not\(\.toast-leave\)/);
  assert.match(play, /TOAST_MAX_ONSCREEN = 3/);
});
