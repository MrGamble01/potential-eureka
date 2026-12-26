const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

const root = join(__dirname, '..');
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const index = readFileSync(join(root, 'index.html'), 'utf8');
const views = readFileSync(join(root, 'js/view-assets.js'), 'utf8');

test('the service worker stamp moved past the December 6 shell', () => {
  assert.match(sw, /const SW_VERSION = 'eureka-20261226-remainingcraft'/);
  assert.doesNotMatch(sw, /eureka-20261226-cataloguecraft/);
  assert.doesNotMatch(sw, /eureka-20261226-arcadecraft/);
  assert.doesNotMatch(sw, /eureka-20261226-fivecraft/);
  assert.doesNotMatch(sw, /eureka-20261226-playedthree/);
  assert.doesNotMatch(sw, /eureka-20261225-tycoondesk/);
  assert.doesNotMatch(sw, /eureka-20261224-tycoonhud6/);
  assert.doesNotMatch(sw, /eureka-20261224-tycoonhud5/);
  assert.doesNotMatch(sw, /eureka-20261224-tycoonpass/);
  assert.doesNotMatch(sw, /eureka-20261224-tycoonfix/);
  assert.doesNotMatch(sw, /eureka-20261224-tycoonplay/);
  assert.doesNotMatch(sw, /eureka-20261224-fivehud/);
  assert.doesNotMatch(sw, /eureka-20261224-playedhud/);
  assert.doesNotMatch(sw, /eureka-20261224-tycoonhud'/);
  assert.doesNotMatch(sw, /eureka-20261224-tycoonhud2/);
  assert.doesNotMatch(sw, /eureka-20261224-tycoonhud3/);
  assert.doesNotMatch(sw, /eureka-20261224-tycoonhud4/);
  assert.doesNotMatch(sw, /eureka-20261223-tycoonhud/);
  assert.doesNotMatch(sw, /eureka-20261221-quickquiet/);
  assert.doesNotMatch(sw, /eureka-20261221-fourquiet/);
  assert.doesNotMatch(sw, /eureka-20261221-tycoonquiet/);
  assert.doesNotMatch(sw, /eureka-20261206-2135-earlyfetch/);
  assert.doesNotMatch(sw, /eureka-20261215-tycoonink/);
  assert.doesNotMatch(sw, /eureka-20261219-inkhud/);
  assert.doesNotMatch(sw, /eureka-20261219-tycoonclean/);
  assert.doesNotMatch(sw, /eureka-20261219-islelaptop/);
  assert.doesNotMatch(sw, /eureka-20261219-aowvale/);
  assert.doesNotMatch(sw, /eureka-20261219-quickhud/);
  assert.doesNotMatch(sw, /eureka-20261219-threehud/);
  assert.doesNotMatch(sw, /eureka-20261219-snakehud/);
  assert.doesNotMatch(sw, /eureka-20261219-breakhud/);
  assert.doesNotMatch(sw, /eureka-20261219-wordhud/);
  assert.doesNotMatch(sw, /eureka-20261219-stackhud/);
});

test('new scripts the pages load are in the offline shell', () => {
  assert.match(sw, /'\/tycoon\/rival-pace\.js'/);
  assert.match(sw, /'\/tycoon\/equity\.js'/);
  assert.match(sw, /'\/tycoon\/staff-math\.js'/);
  assert.match(sw, /'\/tycoon\/soc2\.js'/);
  assert.match(sw, /'\/tycoon\/techdebt\.js'/);
  assert.match(sw, /'\/tycoon\/leaderboard-ui\.js'/);
  assert.match(sw, /'\/tycoon\/desk-events\.js'/);
  assert.match(sw, /'\/homeless-village\/js\/reed\.js'/);
  assert.match(sw, /'\/js\/play-track\.js'/);
});

test('the board stylesheet uses one cache-busting query', () => {
  const query = 'css/games.css?v=20261224fivehud';
  assert.equal(index.split(query).length - 1, 2);
  assert.match(views, new RegExp(query.replace('?', '\\?')));
  assert.doesNotMatch(views, /20261021cabinet/);
  assert.doesNotMatch(index, /20261127flag/);
});
