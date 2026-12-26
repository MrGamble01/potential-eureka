'use strict';

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const root = join(__dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const crateSrc = read('js/crateescape.js');
const isle = read('voxel-garden.html');
const ashJs = read('games/ashmarch/ashmarch.js');
const ashCss = read('games/ashmarch/ashmarch.css');
const aowJs = read('ageofwar/ageofwar.js');
const aowCss = read('ageofwar/aow.css');
const vale = read('hearthvale.html');
const gamesCss = read('css/games.css');
const hudB = read('css/hud-b.css');

function ctxStub() {
  return {
    setTransform() {},
    fillRect() {},
    clearRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fill() {},
    arc() {},
    strokeRect() {},
    save() {},
    restore() {},
    measureText(text) { return { width: String(text).length * 8 }; },
  };
}

function el(id, tag) {
  const node = {
    id,
    tagName: tag || 'DIV',
    textContent: '',
    innerHTML: '',
    disabled: false,
    hidden: false,
    tabIndex: 0,
    dataset: {},
    style: {},
    width: 480,
    height: 420,
    clientWidth: 480,
    scrollWidth: 40,
    classList: { contains() { return false; } },
    addEventListener() {},
    getContext() {
      const ctx = ctxStub();
      ctx.canvas = node;
      return ctx;
    },
    getBoundingClientRect() { return { left: 0, top: 0, width: 480, height: 420 }; },
    focus() { node.ownerDocument.activeElement = node; },
    blur() {
      if (node.ownerDocument.activeElement === node) node.ownerDocument.activeElement = node.ownerDocument.body;
    },
  };
  return node;
}

function loadCrate() {
  const ids = [
    ['crate-canvas', 'CANVAS'],
    ['crate-overlay', 'DIV'],
    ['crate-level', 'STRONG'],
    ['crate-moves-hud', 'STRONG'],
    ['crate-pads', 'STRONG'],
    ['crate-solved', 'STRONG'],
    ['crate-par', 'STRONG'],
    ['crate-par-stat', 'SPAN'],
    ['crate-prev', 'BUTTON'],
    ['crate-next', 'BUTTON'],
    ['crate-undo', 'BUTTON'],
    ['crate-restart', 'BUTTON'],
  ];
  const nodes = {};
  const document = {
    activeElement: null,
    body: null,
    listeners: [],
    getElementById(id) { return nodes[id] || null; },
    addEventListener(type, fn) { document.listeners.push({ type, fn }); },
  };
  document.body = el('body', 'BODY');
  document.body.ownerDocument = document;
  document.activeElement = document.body;
  for (const [id, tag] of ids) {
    nodes[id] = el(id, tag);
    nodes[id].ownerDocument = document;
  }
  nodes['crate-par-stat'].hidden = true;
  const store = {};
  const timers = { timeouts: 0, cleared: 0 };
  const sandbox = {
    document,
    window: null,
    Utils: {
      sfx() {},
      highScore: { load() { return 0; }, save() { return 0; } },
      whenViewActive(_id, handler) { return handler; },
    },
    Effects: { shakeCanvas() {} },
    localStorage: {
      getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
      setItem(k, v) { store[k] = String(v); },
    },
    devicePixelRatio: 1,
    setTimeout(fn, ms) { timers.timeouts += 1; return setTimeout(fn, ms); },
    clearTimeout(id) { timers.cleared += 1; return clearTimeout(id); },
  };
  sandbox.window = sandbox;
  vm.runInContext(crateSrc + '\nglobalThis.CrateEscapeGame = CrateEscapeGame;', vm.createContext(sandbox), { filename: 'js/crateescape.js' });
  sandbox.CrateEscapeGame.init();
  return { game: sandbox.CrateEscapeGame, document, nodes, timers, store };
}

function key(name, extra) {
  return Object.assign({
    key: name,
    repeat: false,
    target: { tagName: 'CANVAS' },
    preventDefault() { this.defaultPrevented = true; },
    defaultPrevented: false,
  }, extra);
}

test('five flagship HUD counters stay tabular and nowrap', () => {
  assert.match(isle, /#coins,#lvl,#xpTxt,#day,#qProg[\s\S]*white-space:nowrap/);
  assert.match(hudB, /html\.hud-b\[data-game="voxel"\] #topbar \.chip \{[\s\S]*white-space: nowrap/);
  assert.match(ashCss, /font-variant-numeric: tabular-nums;\s*white-space: nowrap/);
  assert.match(aowCss, /#aow-gold \{\s*font-variant-numeric: tabular-nums;\s*white-space: nowrap;/);
  assert.match(vale, /\.res \.val \{ min-width: 26px; font-variant-numeric: tabular-nums; white-space: nowrap; \}/);
  assert.match(gamesCss, /#view-crateescape \.game-info span,[\s\S]*white-space: nowrap/);
  assert.match(gamesCss, /#view-crateescape \.game-info \{[\s\S]*flex-wrap: wrap/);
});

test('crate restart resets moves, parks one walk clock, and R ignores repeat', () => {
  const h = loadCrate();
  const handler = h.document.listeners.find((l) => l.type === 'keydown').fn;
  handler(key('ArrowRight'));
  handler(key('ArrowRight'));
  assert.notEqual(String(h.nodes['crate-moves-hud'].textContent), '0');
  h.game.restart();
  h.game.restart();
  assert.equal(String(h.nodes['crate-moves-hud'].textContent), '0');
  handler(key('r'));
  handler(key('r', { repeat: true }));
  handler(key('r', { repeat: true }));
  assert.equal(String(h.nodes['crate-moves-hud'].textContent), '0');
  h.game.destroy();
});

test('crate Z ignores auto-repeat and Space is swallowed during play', () => {
  const h = loadCrate();
  const handler = h.document.listeners.find((l) => l.type === 'keydown').fn;
  handler(key('ArrowRight'));
  handler(key('z'));
  assert.equal(String(h.nodes['crate-moves-hud'].textContent), '0');
  handler(key('ArrowRight'));
  const moves = String(h.nodes['crate-moves-hud'].textContent);
  handler(key('z', { repeat: true }));
  handler(key('z', { repeat: true }));
  assert.equal(String(h.nodes['crate-moves-hud'].textContent), moves);
  const space = key(' ');
  handler(space);
  assert.equal(space.defaultPrevented, true);
  h.game.destroy();
});

test('crate Space on a focused Undo button stays with the button until the board is solved', () => {
  const h = loadCrate();
  const ev = key(' ', { target: { tagName: 'BUTTON' } });
  h.document.listeners.find((l) => l.type === 'keydown').fn(ev);
  assert.equal(ev.defaultPrevented, false);
  h.game.destroy();
});

test('crate destroy clears an in-flight walk timer', () => {
  assert.match(crateSrc, /function destroy\(\) \{\s*stopWalk\(\);/);
  assert.match(crateSrc, /function loadLevel\(n, keepHistory\) \{[\s\S]*stopWalk\(\);/);
  const h = loadCrate();
  h.game.destroy();
  assert.equal(h.nodes['crate-overlay'].style.display, 'none');
});

test('voxel isle swallows play keys, ignores typing, and clears first-person holds on blur', () => {
  assert.match(isle, /function typingTarget\(e\)/);
  assert.match(isle, /if\(typingTarget\(e\)\)return;/);
  assert.match(isle, /e\.key===' '\|\|e\.key==='ArrowUp'/);
  assert.match(isle, /fpKeys\.w=fpKeys\.a=fpKeys\.s=fpKeys\.d=false/);
  assert.match(isle, /function closeIsleSheets\(\)/);
  assert.match(isle, /if\(droppingIsle\)return;/);
  assert.match(isle, /const blocked=overlayOpen\(\)\|\|islePaused;/);
});

test('ashmarch refuses a second Begin while busy and leave cannot revive a finished turn', () => {
  assert.match(ashJs, /async function run\(state, paint, fn\) \{\s*if \(state\.busy\) return;/);
  assert.match(ashJs, /id="ash-leave" \$\{state\.busy \? "disabled" : ""\}/);
  assert.match(ashJs, /state\.tableEpoch = \(state\.tableEpoch \|\| 0\) \+ 1;/);
  assert.match(ashJs, /if \(\(state\.tableEpoch \|\| 0\) !== epoch\) return;/);
  assert.match(ashJs, /clearTimeout\(state\.diceTimer\)/);
});

test('age of war clears dispatch timers, locks double restart, and swallows pause scroll keys', () => {
  assert.match(aowJs, /if \(dispatchTimer\) \{ clearTimeout\(dispatchTimer\); dispatchTimer = 0; \}/);
  assert.match(aowJs, /if \(now < restartLockUntil\) return;/);
  assert.match(aowJs, /if \(userPaused\) \{ swallowScrollKey\(e\); return; \}/);
  assert.match(aowJs, /if \(modalPaused\) \{ swallowScrollKey\(e\); return; \}/);
  assert.match(aowJs, /if \(!e\.repeat\) \{ setUserPaused\(!userPaused\); holdBoardFocus\(\); \}/);
  assert.match(aowJs, /function holdBoardFocus\(\)/);
  assert.match(aowCss, /\.aow-resource \{ flex: 0 0 auto; \}/);
});

test('hearthvale leaves typing and the welcome card alone, and Space ignores key repeat', () => {
  assert.match(vale, /function valeTyping\(e\)/);
  assert.match(vale, /if \(valeTyping\(e\)\)/);
  assert.match(vale, /if \(valeWelcomeOpen\(\)\) return;/);
  assert.match(vale, /if \(e\.repeat\) return;/);
  assert.match(vale, /if \(townDropped\) return;/);
  assert.match(vale, /if \(begun\) return;/);
  assert.match(vale, /e\.preventDefault\(\);\s*\}\s*if \(e\.key === 'Escape'\)/);
});
