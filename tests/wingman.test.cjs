const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/asteroids.js'), 'utf8');
const sandbox = {
  Utils: {
    gameLoop() { return { start() {}, stop() {} }; },
    sfx() {},
  },
};
vm.runInContext(src + '\nglobalThis.AsteroidsGame = AsteroidsGame;', vm.createContext(sandbox), { filename: 'js/asteroids.js' });
const rules = sandbox.AsteroidsGame.rules;

test('Pike sits behind the ship', () => {
  const pose = rules.wingmanPose({ x: 200, y: 200, a: -Math.PI / 2 });
  assert.ok(pose.y > 200, 'a ship facing up leaves Pike astern');
  assert.ok(Math.hypot(pose.x - 200, pose.y - 200) > 20);
});

test('Pike only takes a close pebble, and quiet sees less of the field', () => {
  const ship = { x: 300, y: 260 };
  const rocks = [
    { x: 310, y: 260, tier: 3 },
    { x: 400, y: 260, tier: 1 },
    { x: 340, y: 260, tier: 1 },
  ];
  const fair = rules.wingmanTarget(ship, rocks, 'fair');
  assert.equal(fair.index, 2);
  assert.equal(rules.wingmanTarget(ship, [{ x: 310, y: 260, tier: 3 }], 'sharp'), null);
  const far = [{ x: 400, y: 260, tier: 1 }];
  assert.equal(rules.wingmanTarget(ship, far, 'quiet'), null);
  assert.equal(rules.wingmanTarget(ship, far, 'sharp').index, 0);
  assert.ok(rules.wing.quiet.radius < rules.wing.fair.radius);
  assert.ok(rules.wing.fair.radius < rules.wing.sharp.radius);
});

test('Pike kills are not the scoring path', () => {
  assert.match(src, /destroyRock\(j, false\)/);
  assert.match(src, /if \(credit !== false\)/);
});
