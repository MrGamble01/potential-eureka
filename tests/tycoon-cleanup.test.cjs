const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

test('Startup Tycoon drops takeover leftovers and keeps the core desk', () => {
  const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');
  const climax = readFileSync(join(__dirname, '..', 'js/climax.js'), 'utf8');
  const progression = readFileSync(join(__dirname, '..', 'js/progression.js'), 'utf8');
  assert.doesNotMatch(play, /clash-btn|Hostile takeover|id="clash-chip"/);
  assert.match(play, /key: 'clash'/);
  assert.match(play, /startup-tycoon-v7/);
  assert.match(play, /id:'growth'/);
  assert.match(play, /id:'pricing'/);
  assert.match(play, /id:'enterprise'/);
  assert.match(play, /id:'cs'/);
  assert.doesNotMatch(play, /id:'farmexp'|id:'aicopilot'|id:'cdnspeed'|id:'marketing'|Running Shoes|Adderall Subscription/);
  assert.match(play, /id="fire-modal"/);
  assert.match(play, /id="morale-meter"/);
  assert.match(play, /id="open-leaderboard-btn"/);
  assert.match(play, /soc2\.js/);
  assert.doesNotMatch(climax, /Hostile takeover|kicker: 'Hostile takeover'|Quinn:/);
  assert.match(climax, /kicker: 'Yard raid'/);
  assert.doesNotMatch(progression, /tycoon-takeover|Takeover Beaten/);
  assert.match(progression, /beagle-raid/);
});
