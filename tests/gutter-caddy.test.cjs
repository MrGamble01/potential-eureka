const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/gutterlight.js'), 'utf8');
const sandbox = {};
vm.runInContext(src + '\nglobalThis.GutterlightGame = GutterlightGame;', vm.createContext(sandbox), { filename: 'js/gutterlight.js' });
const rules = sandbox.GutterlightGame.rules;

function holes() {
  const match = src.match(/const HOLES = (\[[\s\S]*?\n  \]);/);
  return new Function('return ' + match[1])();
}

function delta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

const course = holes();

test('Nix aims an open hole at the cup and bends a walled hole off the wall', () => {
  const open = course[0];
  const ball = { x: open.tee[0], y: open.tee[1] };
  const direct = Math.atan2(open.cup[1] - ball.y, open.cup[0] - ball.x);
  const fair = rules.caddyRead(open, ball, 'fair', 0);
  const sharp = rules.caddyRead(open, ball, 'sharp', 0);
  const quiet = rules.caddyRead(open, ball, 'quiet', 0);
  assert.ok(delta(fair.angle, direct) < 0.2, 'fair stays with the open cup');
  assert.ok(delta(sharp.angle, direct) < delta(quiet.angle, direct), 'sharp is tighter than quiet');
  assert.equal(rules.laneAim(open, ball).blocked, false);

  const walled = course[1];
  const tee = { x: walled.tee[0], y: walled.tee[1] };
  const lane = rules.laneAim(walled, tee);
  assert.equal(lane.blocked, true);
  const step = 70;
  const x = tee.x + Math.cos(lane.angle) * step;
  const y = tee.y + Math.sin(lane.angle) * step;
  const wall = walled.walls[0];
  const inside = x >= wall[0] && x <= wall[0] + wall[2] && y >= wall[1] && y <= wall[1] + wall[3];
  assert.equal(inside, false, 'the suggested lane steps into the wall');
});

test('Nix names the line you are already on, and never leaves the power range', () => {
  const open = course[0];
  const ball = { x: open.tee[0], y: open.tee[1] };
  const read = rules.caddyRead(open, ball, 'fair', 0);
  assert.equal(rules.caddyNote(open, ball, read.angle, read), 'Nix: that is the line.');
  assert.ok(read.power >= 0.15 && read.power <= 1);
  const water = course[3];
  const wet = { x: water.tee[0], y: water.tee[1] };
  const into = Math.atan2(water.cup[1] - wet.y, water.cup[0] - wet.x);
  const note = rules.caddyNote(water, wet, into, rules.caddyRead(water, wet, 'fair', 3));
  assert.match(note, /water/);
});

test('the same green always gets the same read', () => {
  const hole = course[4];
  const ball = { x: hole.tee[0], y: hole.tee[1] };
  const a = rules.caddyRead(hole, ball, 'sharp', 4);
  const b = rules.caddyRead(hole, ball, 'sharp', 4);
  assert.equal(a.angle, b.angle);
  assert.equal(a.power, b.power);
  assert.equal(a.call, b.call);
});

test('Vesper plays a full card and sharp is the hot one', () => {
  let quiet = 0;
  let fair = 0;
  let sharp = 0;
  for (let i = 0; i < 9; i++) {
    quiet += rules.vesperHole('quiet', i);
    fair += rules.vesperHole('fair', i);
    sharp += rules.vesperHole('sharp', i);
    assert.equal(rules.vesperHole('fair', i), rules.par[i]);
  }
  assert.ok(sharp < fair && fair < quiet, sharp + ' ' + fair + ' ' + quiet);
  assert.ok(rules.vesperHole('sharp', 2) >= 2);
});
