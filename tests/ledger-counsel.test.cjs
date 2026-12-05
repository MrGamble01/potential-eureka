const assert = require('node:assert/strict');
const test = require('node:test');

const fresh = () => ({
  paused: false,
  lay: 0,
  heat: 0,
  stock: { yard: 4, dock: 0, corner: 0 },
  legs: { haul: '', drop: '' },
});

test('Ivo names an empty haul and never rewrites the book', async () => {
  const { counselLine } = await import('../games/ledger/counsel.js');
  const state = fresh();
  const before = JSON.stringify(state);
  assert.equal(counselLine(state, 'fair'), 'Ivo: the yard is waiting. Staff the haul.');
  assert.equal(counselLine(state, 'quiet'), '');
  assert.equal(JSON.stringify(state), before);
});

test('heat outranks staffing, and a pause or a lay-low silences him', async () => {
  const { counselLine } = await import('../games/ledger/counsel.js');
  const hot = fresh();
  hot.heat = 90;
  hot.legs.haul = 'mara';
  hot.legs.drop = 'ivo';
  assert.equal(counselLine(hot, 'quiet'), 'Ivo: lay low. The street is too hot.');
  hot.heat = 72;
  assert.equal(counselLine(hot, 'fair'), 'Ivo: heat is climbing. A lay-low would cool it.');
  assert.equal(counselLine(hot, 'quiet'), '');
  hot.paused = true;
  assert.equal(counselLine(hot, 'sharp'), '');
  hot.paused = false;
  hot.lay = 3;
  assert.equal(counselLine(hot, 'sharp'), '');
});

test('Sharp names a loaded dock, and a staffed book with mid heat', async () => {
  const { counselLine } = await import('../games/ledger/counsel.js');
  const state = fresh();
  state.legs.haul = 'mara';
  state.stock.yard = 0;
  state.stock.dock = 3;
  assert.equal(counselLine(state, 'sharp'), 'Ivo: the dock is holding crates. Staff the drop.');
  assert.equal(counselLine(state, 'fair'), '');
  state.legs.drop = 'ivo';
  state.heat = 50;
  assert.equal(counselLine(state, 'sharp'), 'Ivo: heat is 50. There is still room before a lay-low.');
  assert.equal(counselLine(state, 'fair'), '');
});
