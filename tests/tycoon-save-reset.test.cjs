const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

const play = readFileSync(join(__dirname, '..', 'tycoon/play.html'), 'utf8');

test('startup-tycoon-v7 stays the save key and version gate', () => {
  assert.match(play, /save:\s+VARIANT\.saveKey \|\| 'startup-tycoon-v7'/);
  assert.match(play, /const SAVE_VERSION = 7;/);
  assert.match(play, /const SAVE_KEY = LS\.save;/);
  assert.match(play, /function saveGame\(\)/);
  assert.match(play, /function loadGame\(\)/);
  assert.match(play, /localStorage\.setItem\(SAVE_KEY, JSON\.stringify\(p\)\)/);
  assert.match(play, /const raw = localStorage\.getItem\(SAVE_KEY\);/);
  assert.match(play, /if \(_restarting\) return;/);
  assert.doesNotMatch(play, /Hostile takeover/);
});

test('save and load walk the same schema, including SOC 2 and tech debt', () => {
  assert.match(play, /const SAVE_SCHEMA = \[/);
  assert.match(play, /for \(const f of SAVE_SCHEMA\) f\.write\(p\);/);
  assert.match(play, /for \(const f of SAVE_SCHEMA\) f\.read\(p\);/);
  assert.match(play, /if \(window\.TycoonSoc2\) \{\s*const soc2 = TycoonSoc2\.serialize\(\);/);
  assert.match(play, /if \(window\.TycoonSoc2\) TycoonSoc2\.hydrate\(p\.soc2\);/);
  assert.match(play, /if \(window\.TycoonTechDebt\) TycoonTechDebt\.hydrate\(p\.techDebt\);/);
  assert.match(play, /key: 'cash'/);
  assert.match(play, /state\.cash = readMoney\(p\.cash\);/);
  assert.match(play, /state\.allTimeCash = readMoney\(p\.allTimeCash\);/);
  assert.match(play, /if \(!p \|\| typeof p !== 'object' \|\| Array\.isArray\(p\)\) return;/);
  assert.match(play, /const workerCount = saveCount\(p\.ideaWorkers, 64\);/);
  assert.match(play, /const _isFreshStart = state\.allTimeCash === 0 && ideaWorkers\.length === 0/);
  assert.match(play, /const n = saveCount\(p\.eaCount, 16\);/);
  assert.match(play, /id="morale-meter"/);
  assert.match(play, /id="fire-modal"/);
  assert.match(play, /id="open-leaderboard-btn"/);
});

function loadNamed(name) {
  const start = play.indexOf('function ' + name);
  assert.ok(start >= 0, name + ' is missing from play.html');
  let i = play.indexOf('{', start);
  let depth = 0;
  for (; i < play.length; i++) {
    if (play[i] === '{') depth++;
    else if (play[i] === '}') {
      depth--;
      if (depth === 0) return new Function(play.slice(start, i + 1) + '; return ' + name + ';')();
    }
  }
  throw new Error(name + ' is unterminated');
}

test('corrupt cash and roster counts cannot hire from a broken purse', () => {
  const readMoney = loadNamed('readMoney');
  const saveCount = loadNamed('saveCount');
  assert.equal(readMoney(400), 400);
  assert.equal(readMoney('400'), 400);
  assert.equal(readMoney('lots'), 0);
  assert.equal(readMoney(Infinity), 0);
  assert.equal(readMoney(-12), 0);
  assert.equal(readMoney(NaN), 0);
  assert.equal(saveCount(3, 64), 3);
  assert.equal(saveCount(80, 64), 64);
  assert.equal(saveCount(-4, 64), 0);
  assert.equal(saveCount(1e9, 16), 16);
  assert.equal(saveCount('nope', 16), 0);
});

test('restart wipes the v7 save and stops the autosave from writing it back', () => {
  assert.match(play, /document\.getElementById\('restart-btn'\)\.addEventListener\('click'/);
  assert.match(play, /Restart the game\? All progress/);
  assert.match(play, /_restarting = true;/);
  assert.match(play, /lsRemove\(LS\.save\);/);
  assert.match(play, /setInterval\(saveGame, 5000\);/);
  assert.match(play, /addEventListener\('beforeunload', saveGame\);/);
  assert.match(play, /if \(window\.TycoonEquity && TycoonEquity\.reset\) TycoonEquity\.reset\(\);/);
});
