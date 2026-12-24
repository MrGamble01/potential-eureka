const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

test('laptop chrome keeps the games pill, floors button, and camera apart', () => {
  const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');
  assert.match(play, /html\.hud #left-panel \{\s*width: 300px;[\s\S]*?top: 58px;[\s\S]*?padding-top: 8px;[\s\S]*?z-index: 22;/);
  assert.match(play, /html\.hud #elevator-btn \{ left: 328px; bottom: 18px; z-index: 23; \}/);
  assert.match(play, /html\.hud #tyc-moments \{ bottom: calc\(240px \+ env\(safe-area-inset-bottom, 0px\)\); \}/);
  const phone = play.slice(play.indexOf('@media (max-width: 900px)'));
  assert.match(phone, /#elevator-btn \{[^}]*left: calc\(14px \+ env\(safe-area-inset-left, 0px\)\)/);
});
