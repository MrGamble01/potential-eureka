const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const staff = require('../tycoon/staff-math.js');

test('a new hire is good or bad, and the rating stays hidden until two ships', () => {
  assert.equal(staff.rollQuality(() => 0.1), 'bad');
  assert.equal(staff.rollQuality(() => 0.9), 'good');
  assert.equal(staff.qualityMult('good'), 1.15);
  assert.equal(staff.qualityMult('bad'), 0.82);
  assert.equal(staff.qualityMult('solid'), 1);
  assert.equal(staff.qualityMult('nope'), 1);
  assert.deepEqual(staff.qualityView('bad', 0), { label: 'Settling in', tone: 'wait' });
  assert.deepEqual(staff.qualityView('bad', 1), { label: 'Settling in', tone: 'wait' });
  assert.equal(staff.justRevealed(2), true);
  assert.equal(staff.justRevealed(3), false);
  assert.deepEqual(staff.qualityView('good', 2), { label: 'Strong', tone: 'good' });
  assert.deepEqual(staff.qualityView('bad', 2), { label: 'Struggling', tone: 'bad' });
  assert.deepEqual(staff.qualityView('solid', 2), { label: 'Solid', tone: 'solid' });
});

test('morale scales output from 0.75x to 1.15x and leaves 70 where it already was', () => {
  assert.equal(staff.moraleOutputMult(0), 0.75);
  assert.ok(Math.abs(staff.moraleOutputMult(70) - 1.12) < 1e-9);
  assert.ok(Math.abs(staff.moraleOutputMult(100) - 1.15) < 1e-9);
  assert.ok(staff.moraleOutputMult(100) > staff.moraleOutputMult(70));
  assert.ok(staff.moraleOutputMult(70) > staff.moraleOutputMult(0));
  const drifted = staff.driftMorale(62, 20, 70, 0.05);
  assert.equal(drifted, 63);
  assert.equal(staff.driftMorale(78, 20, 70, 0.05), 77);
  assert.equal(staff.driftMorale(70, 20, 70, 0.05), 70);
  assert.equal(staff.decayPulse(-8, 10, 0.4), -4);
  assert.equal(staff.hireBurst(2), 0);
  assert.equal(staff.hireBurst(3), 6);
});

test('quality and morale travel with the roster and the meter is on the team panel', () => {
  const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');
  assert.match(play, /startup-tycoon-v7/);
  assert.match(play, /id="morale-meter"/);
  assert.match(play, /id="morale-readout"/);
  assert.match(play, /ideaWorkerQuality/);
  assert.match(play, /ideaWorkerMorale/);
  assert.match(play, /ideaWorkerShipped/);
  assert.match(play, /qualityWorkMult\(w\)/);
  assert.match(play, /noteHireMorale\(\)/);
  assert.match(play, /class="q-badge/);
});
