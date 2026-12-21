const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

test('a fresh office leads with the hire and locks the later panels', () => {
  const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');
  assert.match(play, /function syncFirstMinute\(\)/);
  assert.match(play, /anchor\.insertAdjacentElement\('afterend', team\)/);
  assert.match(play, /people >= 3/);
  assert.match(play, /panel\.classList\.toggle\('soc-locked', !socOpen\)/);
  assert.match(play, /panel\.classList\.toggle\('debt-locked', !\(totalFeaturesShipped > 0\)\)/);
  assert.match(play, /html\.hud #left-panel\.soc-locked #soc2-panel::after/);
  assert.match(play, /Unlocks at 3 people/);
  assert.match(play, /html\.hud #left-panel\.debt-locked #debt-panel \{ display: none; \}/);
  assert.match(play, /ext\.hidden = !staffed/);
  assert.match(play, /document\.documentElement\.classList\.toggle\('soc-medals-locked', !socOpen\)/);
  assert.match(play, /startup-tycoon-v7/);
});
