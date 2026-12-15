const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

test('laptop chrome uses one ink, one gold accent, and a louder cash rate', () => {
  const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');
  assert.match(play, /background: #1a1612;/);
  assert.match(play, /html\.hud #metrics-hud #m-rate \{ font-size: 22px; color: #7ee787; \}/);
  assert.match(play, /html\.hud #cash-hud \{\s*font-size: 34px;/);
  assert.match(play, /color: #e3b341;/);
  assert.match(play, /function quietTitles\(\)/);
  assert.match(play, /startup-tycoon-v7/);
});
