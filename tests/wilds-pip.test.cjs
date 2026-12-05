const assert = require('node:assert/strict');
const test = require('node:test');
const api = require('../js/hearthvale-expedition.js');

function tile(extra) {
  return Object.assign({ kind: 'trail', depth: 1, feature: null, enemy: null }, extra || {});
}

function board() {
  const tiles = [];
  for (let y = 0; y < 11; y++) {
    const row = [];
    for (let x = 0; x < 11; x++) row.push(tile());
    tiles.push(row);
  }
  tiles[0][5].enemy = { name: 'Grey Maw', kind: 'wolf', hp: 4, maxHp: 4, atk: 2, gold: 1, pelts: 0, depth: 5 };
  tiles[5][10].feature = { type: 'cache', gold: 3, food: 1 };
  return {
    cols: 11,
    rows: 11,
    tiles: tiles,
  };
}

function scout(food) {
  return {
    phase: 'explore',
    x: 5,
    y: 5,
    food: food,
    seen: { '5,5': true },
    cleared: {},
    exp: null,
  };
}

test('Pip names a beast in the dark and does not touch the sack', () => {
  const exp = board();
  const run = scout(4);
  const before = JSON.stringify(run);
  const fair = api.pipLook(exp, run, 'fair');
  assert.equal(fair.text, 'Pip: a beast stirs to the north.');
  assert.equal(fair.mark, null);
  const sharp = api.pipLook(exp, run, 'sharp');
  assert.equal(sharp.mark.x, 5);
  assert.equal(sharp.mark.y, 0);
  assert.equal(JSON.stringify(run), before);
  const quiet = api.pipLook(exp, run, 'quiet');
  assert.equal(quiet.text, '');
  assert.equal(quiet.mark, null);
});

test('a thin sack is the only thing Quiet mentions', () => {
  const heard = api.pipLook(board(), scout(2), 'quiet');
  assert.equal(heard.text, 'Pip: the sack is down to 2.');
  assert.equal(heard.mark, null);
  const fair = api.pipLook(board(), scout(1), 'fair');
  assert.match(fair.text, /beast stirs to the north/);
  assert.match(fair.text, /sack is down to 1/);
});

test('a seen tile and a cleared beast stay quiet', () => {
  const exp = board();
  const run = scout(4);
  run.seen['5,0'] = true;
  const heard = api.pipLook(exp, run, 'sharp');
  assert.equal(heard.text, 'Pip: a cache sits to the east.');
  assert.equal(heard.mark.x, 10);
  assert.equal(heard.mark.y, 5);
  run.cleared['10,5'] = 'cache';
  delete run.seen['5,0'];
  run.cleared['5,0'] = 'enemy';
  assert.equal(api.pipLook(exp, run, 'fair').text, '');
});
