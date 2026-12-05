const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const src = readFileSync(join(__dirname, '..', 'js/connect4.js'), 'utf8');
const sandbox = { Utils: { sfx() {} } };
vm.runInContext(src + '\nglobalThis.ConnectFourGame = ConnectFourGame;', vm.createContext(sandbox), { filename: 'js/connect4.js' });
const echoed = sandbox.ConnectFourGame.rules.echoedTap;

test('the click that follows a touch is not a second disc', () => {
  assert.equal(echoed(1000, 1000), true);
  assert.equal(echoed(1000, 1300), true);
  assert.equal(echoed(1000, 1399), true);
  assert.equal(echoed(1000, 1400), false);
  assert.equal(echoed(1000, 2000), false);
  assert.equal(echoed(1000, 999), false);
  assert.equal(echoed(NaN, 1000), false);
  assert.equal(echoed(1000, NaN), false);
});
