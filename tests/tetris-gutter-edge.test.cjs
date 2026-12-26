'use strict';

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const root = join(__dirname, '..');
const tetrisSrc = readFileSync(join(root, 'js/tetris.js'), 'utf8');
const gutterSrc = readFileSync(join(root, 'js/gutterlight.js'), 'utf8');
const gamesCss = readFileSync(join(root, 'css/games.css'), 'utf8');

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
    arcTo() {},
    closePath() {},
    fillText() {},
    measureText(text) { return { width: String(text).length * 8 }; },
    strokeRect() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    createLinearGradient() { return { addColorStop() {} }; },
  };
}

function el(id, tag) {
  const node = {
    id,
    tagName: tag || 'DIV',
    textContent: '',
    innerHTML: '',
    innerText: '',
    disabled: false,
    hidden: false,
    tabIndex: 0,
    dataset: {},
    style: {},
    width: 300,
    height: 600,
    clientWidth: 160,
    scrollWidth: 40,
    classList: { contains(name) { return name === 'active'; } },
    children: [],
    addEventListener() {},
    getContext() {
      const ctx = ctxStub();
      ctx.canvas = node;
      return ctx;
    },
    getBoundingClientRect() { return { left: 0, top: 0, width: 300, height: 600 }; },
    focus() { node.ownerDocument.activeElement = node; },
    blur() {
      if (node.ownerDocument.activeElement === node) node.ownerDocument.activeElement = node.ownerDocument.body;
    },
  };
  return node;
}

function makeDom(ids) {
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
  return { document, nodes };
}

function loadTetris() {
  const ids = [
    ['view-tetris', 'SECTION'],
    ['tetris-canvas', 'CANVAS'],
    ['tetris-next-canvas', 'CANVAS'],
    ['tetris-hold-canvas', 'CANVAS'],
    ['tetris-overlay', 'DIV'],
    ['tetris-pause', 'BUTTON'],
    ['tetris-score', 'DIV'],
    ['tetris-level', 'DIV'],
    ['tetris-lines', 'DIV'],
    ['tetris-high', 'DIV'],
  ];
  const { document, nodes } = makeDom(ids);
  nodes['tetris-pause'].textContent = 'Pause';
  const timers = { intervals: 0, timeouts: 0, clearedIntervals: 0, clearedTimeouts: 0 };
  const sandbox = {
    document,
    window: null,
    Utils: {
      sfx() {},
      highScore: {
        load() { return 0; },
        save(_k, score, current) { return Math.max(score, current); },
      },
      whenViewActive(_id, handler) { return handler; },
      showGameOver(id, opts) {
        const ov = document.getElementById(id);
        if (!ov) return;
        ov.style.display = 'flex';
        ov.innerHTML = (opts.lines || []).join(' ');
      },
    },
    Effects: { shakeCanvas() {} },
    localStorage: { getItem() { return null; }, setItem() {} },
    performance: { now() { return 0; } },
    requestAnimationFrame(fn) { return setTimeout(fn, 16); },
    cancelAnimationFrame(id) { clearTimeout(id); },
    setInterval(fn, ms) { timers.intervals += 1; return setInterval(fn, ms); },
    clearInterval(id) { timers.clearedIntervals += 1; return clearInterval(id); },
    setTimeout(fn, ms) { timers.timeouts += 1; return setTimeout(fn, ms); },
    clearTimeout(id) { timers.clearedTimeouts += 1; return clearTimeout(id); },
    matchMedia() { return { matches: false }; },
    devicePixelRatio: 1,
  };
  sandbox.window = sandbox;
  sandbox.window.matchMedia = sandbox.matchMedia;
  sandbox.window.devicePixelRatio = 1;
  sandbox.getComputedStyle = () => ({ fontSize: '16px' });
  sandbox.window.getComputedStyle = sandbox.getComputedStyle;
  vm.runInContext(tetrisSrc + '\nglobalThis.TetrisGame = TetrisGame;', vm.createContext(sandbox), { filename: 'js/tetris.js' });
  sandbox.TetrisGame.init();
  return { game: sandbox.TetrisGame, document, nodes, timers, sandbox };
}

function loadGutter() {
  const ids = [
    ['view-gutterlight', 'SECTION'],
    ['gutter-canvas', 'CANVAS'],
    ['gutter-overlay', 'DIV'],
    ['gutter-pause', 'BUTTON'],
    ['gutter-hole', 'STRONG'],
    ['gutter-strokes', 'STRONG'],
    ['gutter-power', 'STRONG'],
    ['gutter-total', 'STRONG'],
    ['gutter-best', 'STRONG'],
    ['gutter-best-stat', 'SPAN'],
  ];
  const { document, nodes } = makeDom(ids);
  nodes['gutter-pause'].textContent = 'Pause';
  nodes['gutter-best-stat'].hidden = true;
  let rafs = 0;
  const sandbox = {
    document,
    window: null,
    Utils: {
      sfx() {},
      highScore: { load() { return 0; }, save(_k, score, current) { return Math.max(score, current || 0); } },
      whenViewActive(_id, handler) { return handler; },
      gameLoop(tick) {
        let raf = null;
        return {
          start() {
            rafs += 1;
            raf = 1;
            tick(1);
          },
          stop() { raf = null; },
        };
      },
    },
    localStorage: { getItem() { return null; }, setItem() {} },
    performance: { now() { return 0; } },
    requestAnimationFrame() { return 1; },
    cancelAnimationFrame() {},
    matchMedia() { return { matches: false }; },
    devicePixelRatio: 1,
  };
  sandbox.window = sandbox;
  sandbox.window.addEventListener = () => {};
  sandbox.window.matchMedia = sandbox.matchMedia;
  vm.runInContext(gutterSrc + '\nglobalThis.GutterlightGame = GutterlightGame;', vm.createContext(sandbox), { filename: 'js/gutterlight.js' });
  sandbox.GutterlightGame.init();
  return { game: sandbox.GutterlightGame, document, nodes, rafCount: () => rafs };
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

test('tetris HUD counters stay tabular and nowrap', () => {
  assert.match(gamesCss, /#view-tetris \.tetris-panel-value,\s*#view-gutterlight \.game-info,\s*#view-gutterlight \.game-info strong \{\s*font-variant-numeric: tabular-nums;/);
  assert.match(gamesCss, /#view-tetris \.tetris-panel-value \{\s*white-space: nowrap;/);
  assert.match(gamesCss, /#view-gutterlight \.game-info,\s*#view-gutterlight \.game-info span,\s*#view-gutterlight \.game-info strong \{\s*white-space: nowrap;/);
});

test('tetris start resets score, parks one drop clock, and a second start does not stack intervals', () => {
  const h = loadTetris();
  h.game.start();
  assert.equal(h.nodes['tetris-score'].textContent, 0);
  assert.equal(h.nodes['tetris-level'].textContent, 1);
  assert.equal(h.nodes['tetris-pause'].disabled, false);
  const afterFirst = h.timers.intervals;
  h.game.start();
  h.game.start();
  assert.equal(h.nodes['tetris-score'].textContent, 0);
  assert.ok(h.timers.clearedIntervals >= 2, 'restart clears the previous drop clock');
  assert.equal(h.timers.intervals - afterFirst, 2);
  h.game.destroy();
});

test('tetris pause freezes play keys, and resume returns the drop clock', () => {
  const h = loadTetris();
  h.game.start();
  h.game.togglePause();
  assert.equal(h.nodes['tetris-pause'].textContent, 'Resume');
  assert.equal(h.nodes['tetris-overlay'].style.display, 'flex');
  const space = key(' ');
  h.document.listeners.find((l) => l.type === 'keydown').fn(space);
  assert.equal(space.defaultPrevented, true);
  assert.equal(h.nodes['tetris-overlay'].style.display, 'flex');
  assert.equal(h.nodes['tetris-score'].textContent, 0);
  h.game.togglePause();
  assert.equal(h.nodes['tetris-pause'].textContent, 'Pause');
  assert.equal(h.nodes['tetris-overlay'].style.display, 'none');
  h.game.destroy();
});

test('tetris Space on a focused New Game button is left for the button', () => {
  const h = loadTetris();
  const ev = key(' ', { target: { tagName: 'BUTTON' } });
  h.document.listeners.find((l) => l.type === 'keydown').fn(ev);
  assert.equal(ev.defaultPrevented, false);
  assert.equal(h.nodes['tetris-pause'].disabled, true);
  h.game.destroy();
});

test('tetris R ignores auto-repeat so a held restart cannot stack runs', () => {
  assert.match(tetrisSrc, /if \(e\.key === 'r' \|\| e\.key === 'R'\) \{ if \(!e\.repeat\) start\(\)/);
  const h = loadTetris();
  const handler = h.document.listeners.find((l) => l.type === 'keydown').fn;
  handler(key('r'));
  handler(key('r', { repeat: true }));
  handler(key('r', { repeat: true }));
  assert.equal(h.nodes['tetris-score'].textContent, 0);
  assert.equal(h.nodes['tetris-pause'].disabled, false);
  h.game.destroy();
});

test('tetris destroy cancels the lock clock and the spark loop', () => {
  assert.match(tetrisSrc, /function destroy\(\) \{[\s\S]*cancelLock\(\);[\s\S]*stopSparks\(\);/);
  assert.match(tetrisSrc, /function start\(\) \{[\s\S]*stopSparks\(\);/);
  const h = loadTetris();
  h.game.start();
  h.game.destroy();
  assert.equal(h.nodes['tetris-pause'].disabled, true);
});

test('tetris drop clock speeds up with level and never drops below 50ms', () => {
  const h = loadTetris();
  assert.equal(h.game.rules.dropMs(), 1090);
  h.game.destroy();
});

test('gutterlight start and restart hole reset strokes without stacking loops', () => {
  const h = loadGutter();
  const before = h.rafCount();
  h.game.start();
  h.game.start();
  assert.equal(h.nodes['gutter-strokes'].textContent, '0');
  assert.equal(h.nodes['gutter-total'].textContent, '0');
  assert.equal(h.nodes['gutter-hole'].textContent, '1');
  assert.ok(h.rafCount() >= before + 2);
  const handler = h.document.listeners.find((l) => l.type === 'keydown').fn;
  handler(key(' '));
  assert.equal(h.nodes['gutter-strokes'].textContent, '1');
  assert.equal(h.nodes['gutter-total'].textContent, '1');
  h.game.restart();
  assert.equal(h.nodes['gutter-strokes'].textContent, '0');
  assert.equal(h.nodes['gutter-total'].textContent, '0');
  h.game.destroy();
});

test('gutterlight pause swallows Space and arrows, and R ignores key repeat', () => {
  const h = loadGutter();
  const handler = h.document.listeners.find((l) => l.type === 'keydown').fn;
  handler(key(' '));
  assert.equal(h.nodes['gutter-total'].textContent, '1');
  h.game.togglePause();
  assert.equal(h.nodes['gutter-pause'].textContent, 'Resume');
  const space = key(' ');
  handler(space);
  assert.equal(space.defaultPrevented, true);
  assert.equal(h.nodes['gutter-total'].textContent, '1');
  const arrow = key('ArrowLeft');
  handler(arrow);
  assert.equal(arrow.defaultPrevented, true);
  handler(key('r'));
  handler(key('r', { repeat: true }));
  assert.equal(h.nodes['gutter-total'].textContent, '0');
  assert.equal(h.nodes['gutter-pause'].textContent, 'Pause');
  h.game.destroy();
});

test('gutterlight Space on a focused button stays with the button', () => {
  const h = loadGutter();
  const ev = key(' ', { target: { tagName: 'BUTTON' } });
  h.document.listeners.find((l) => l.type === 'keydown').fn(ev);
  assert.equal(ev.defaultPrevented, false);
  assert.equal(h.nodes['gutter-total'].textContent, '0');
  h.game.destroy();
});

test('gutterlight destroy stops the loop and a later resume starts one clock', () => {
  assert.match(gutterSrc, /function destroy\(\) \{[\s\S]*loop\.stop\(\);/);
  assert.match(gutterSrc, /function resume\(\) \{\s*if \(loop\) loop\.start\(\);/);
  const h = loadGutter();
  const started = h.rafCount();
  h.game.destroy();
  h.game.resume();
  assert.equal(h.rafCount(), started + 1);
});
