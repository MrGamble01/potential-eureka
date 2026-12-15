const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

test('a laptop purchase column uses one radius and a readable cost', () => {
  const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');
  assert.match(play, /html\.hud #left-panel \{ width: 300px;/);
  assert.match(play, /html\.hud \.upg-btn \{\s*border-radius: 10px;/);
  assert.match(play, /startup-tycoon-v7/);
  const phone = play.match(/@media \(max-width: 900px\) \{[\s\S]*?#left-panel \{/);
  assert.ok(phone, 'the phone drawer rules are still present');
});
