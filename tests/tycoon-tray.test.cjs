const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

test('laptop notices share one stack and achievements share one tray', () => {
  const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');
  assert.match(play, /id="office-tray"/);
  assert.match(play, /function noteAchievement/);
  assert.match(play, /function parkOfficeNotices/);
  assert.match(play, /if \(cls && String\(cls\)\.includes\('milestone'\)\) noteAchievement\(msg\)/);
  assert.match(play, /html\.hud #toast-container \{\s*top: 78px;/);
  assert.match(play, /html\.hud #office-tray \{ display: none; \}/);
  assert.match(play, /startup-tycoon-v7/);
});
