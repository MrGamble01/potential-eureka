const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

test('an engineer card shows the name and a colored quality label', () => {
  const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');
  assert.match(play, /class="team-card q-card-' \+ view\.tone/);
  assert.match(play, /class="who-name"/);
  assert.match(play, /class="q-badge q-' \+ view\.tone/);
  assert.match(play, /\.team-card\.q-card-good \{ border-left-color: #3fb950; \}/);
  assert.match(play, /\.team-card\.q-card-bad \{ border-left-color: #ff8a82; \}/);
  assert.match(play, /\.fire-btn \{[\s\S]{0,180}min-height: 44px/);
  assert.match(play, /startup-tycoon-v7/);
});
