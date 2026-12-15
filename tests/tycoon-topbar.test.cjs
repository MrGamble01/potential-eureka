const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

test('the laptop card shows cash, payroll, and morale without hiding the phone stack', () => {
  const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');
  assert.match(play, /id="m-payroll"/);
  assert.match(play, /id="m-morale-hud"/);
  assert.match(play, /@media \(min-width: 1100px\)/);
  assert.match(play, /startup-tycoon-v7/);
  const phone = play.slice(play.indexOf('@media (max-width: 900px)'));
  assert.match(phone, /#metrics-hud \{/);
  assert.match(play, /#goal-hud \{[\s\S]{0,500}pointer-events: none/);
  assert.match(play, /#goal-hud \{[\s\S]{0,700}z-index: 8/);
  assert.match(play, /#goal-hud:not\(\.goal-compact\) \{\s*top: auto;\s*bottom: 58px;/);
  assert.match(play, /function tickCashHud/);
  assert.match(play, /fmtCash\(Math\.max\(0, _cashDisplayed\)\)/);
  assert.match(play, /renderTeamRoster\.enter = true/);
  assert.match(play, /renderTeamRoster\.letGo = true/);
  assert.match(play, /just-bought/);
});
