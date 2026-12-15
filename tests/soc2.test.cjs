const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');

const root = join(__dirname, '..');
const src = readFileSync(join(root, 'tycoon/soc2.js'), 'utf8');
const sandbox = {};
vm.runInContext(src, vm.createContext(sandbox), { filename: 'tycoon/soc2.js' });
const Soc2 = sandbox.TycoonSoc2;
const play = readFileSync(join(root, 'tycoon/play.html'), 'utf8');
const sw = readFileSync(join(root, 'sw.js'), 'utf8');

const ready = { cash: 2500, team: 3, morale: null };
const rich = { cash: 20000, team: 5, morale: 80 };

function advance(state, seconds, ctx) {
  let s = state;
  let last = { state: s, earned: null, paused: null };
  const whole = Math.floor(seconds);
  for (let i = 0; i < whole; i++) {
    last = Soc2.tick(s, 1, ctx);
    s = last.state;
    if (last.earned || last.paused) return last;
  }
  const frac = Math.round((seconds - whole) * 1000) / 1000;
  if (frac > 0 && !last.earned && !last.paused) {
    last = Soc2.tick(s, frac, ctx);
  }
  return last;
}

test('type I and type II prices, clocks, and team gates', () => {
  assert.equal(Soc2.TYPE1.cost, 2500);
  assert.equal(Soc2.TYPE1.seconds, 60);
  assert.equal(Soc2.TYPE1.minTeam, 3);
  assert.equal(Soc2.TYPE1.mult, 1.4);
  assert.equal(Soc2.TYPE2.cost, 12000);
  assert.equal(Soc2.TYPE2.seconds, 180);
  assert.equal(Soc2.TYPE2.minTeam, 5);
  assert.equal(Soc2.TYPE2.minMorale, 55);
  assert.equal(Soc2.TYPE2.mult, 1.55);
  assert.equal(Soc2.QUIPS.type1[0], 'screenshot of MFA enabled');
});

test('a broke or short-staffed office cannot open type I', () => {
  const broke = Soc2.start(Soc2.fresh(), 'type1', { cash: 2499, team: 3 });
  assert.equal(broke.ok, false);
  assert.equal(broke.cost, 0);
  assert.match(broke.reasons.join(' '), /Need \$1 more/);
  const few = Soc2.start(Soc2.fresh(), 'type1', { cash: 9000, team: 2 });
  assert.equal(few.ok, false);
  assert.match(few.reasons.join(' '), /3 people/);
  const view = Soc2.view(Soc2.fresh(), { cash: 0, team: 0 });
  assert.equal(view.quip, 'screenshot of MFA enabled');
  assert.equal(view.type1.status, 'locked');
  assert.match(view.type1.button, /\$2,500/);
  assert.match(view.type1.meta, /60s/);
  assert.match(view.type1.line, /3 people/);
  assert.equal(view.multiplier, 1);
});

test('type I spends its clock only while the team stays staffed', () => {
  const opened = Soc2.start(Soc2.fresh(), 'type1', { ...ready, quipIndex: 0 });
  assert.equal(opened.ok, true);
  assert.equal(opened.cost, 2500);
  assert.equal(opened.state.active.quip, 'screenshot of MFA enabled');
  assert.equal(Soc2.fresh().active, null);
  const half = advance(opened.state, 30, ready);
  assert.equal(half.earned, null);
  assert.equal(half.state.active.elapsed, 30);
  assert.equal(Soc2.view(half.state, ready).type1.status, 'running');
  assert.equal(Soc2.view(half.state, ready).type1.progress, 0.5);
  const paused = Soc2.tick(half.state, 10, { team: 1, cash: 0 });
  assert.match(paused.paused, /3 people/);
  assert.equal(paused.state.active.elapsed, 30);
  assert.equal(Soc2.view(paused.state, { team: 1 }).type1.status, 'paused');
  const stalled = Soc2.tick(half.state, 0, ready);
  assert.equal(stalled.state.active.elapsed, 30);
  const capped = Soc2.tick(half.state, 100, ready);
  assert.equal(capped.state.active.elapsed, 31);
  let state = half.state;
  let last;
  for (let i = 0; i < 30; i++) {
    last = Soc2.tick(state, 1, ready);
    state = last.state;
  }
  assert.equal(last.earned, 'type1');
  assert.equal(last.state.active, null);
  assert.equal(Soc2.revenueMult(last.state), 1.4);
  assert.equal(Soc2.view(last.state, ready).type1.status, 'earned');
  assert.equal(Soc2.view(last.state, ready).quip, Soc2.QUIPS.type2[0]);
});

test('type II stays locked until type I, then pauses if morale slips', () => {
  const early = Soc2.start(Soc2.fresh(), 'type2', rich);
  assert.equal(early.ok, false);
  assert.equal(Soc2.view(Soc2.fresh(), rich).type2.button, 'Earn Type I first');
  const earned = { v: 1, earned: { type1: true, type2: false }, active: null };
  assert.equal(Soc2.canStart(earned, 'type2', { cash: 11999, team: 5, morale: 80 }).ok, false);
  assert.equal(Soc2.canStart(earned, 'type2', { cash: 12000, team: 4, morale: 80 }).ok, false);
  assert.equal(Soc2.canStart(earned, 'type2', { cash: 12000, team: 5, morale: 40 }).ok, false);
  assert.equal(Soc2.canStart(earned, 'type2', { cash: 12000, team: 5, morale: 55 }).ok, true);
  assert.equal(Soc2.canStart(earned, 'type2', { cash: 12000, team: 5, morale: null }).ok, true);
  const opened = Soc2.start(earned, 'type2', { ...rich, quipIndex: 1 });
  assert.equal(opened.ok, true);
  assert.equal(opened.cost, 12000);
  const dipped = Soc2.tick(opened.state, 8, { team: 5, morale: 54 });
  assert.match(dipped.paused, /55/);
  assert.equal(dipped.state.active.elapsed, 0);
  const noMorale = advance(opened.state, 8, { team: 5, morale: null });
  assert.equal(noMorale.paused, null);
  assert.equal(noMorale.state.active.elapsed, 8);
  let state = opened.state;
  let last;
  for (let i = 0; i < 180; i++) {
    last = Soc2.tick(state, 1, { team: 5, morale: 70 });
    state = last.state;
  }
  assert.equal(last.earned, 'type2');
  assert.equal(Soc2.revenueMult(last.state), 2.17);
  assert.equal(Soc2.view(last.state, rich).multiplier, 2.17);
  const again = Soc2.start(last.state, 'type1', rich);
  assert.equal(again.ok, false);
  assert.match(again.reasons.join(' '), /books/);
});

test('old saves and junk hydrate without dropping a badge that was earned', () => {
  for (const raw of [undefined, null, 4, 'nope', [], { cash: 10 }, { active: { id: 'bogus', elapsed: 9 } }]) {
    const loaded = Soc2.hydrate(raw);
    assert.equal(loaded.earned.type1, false);
    assert.equal(loaded.earned.type2, false);
    assert.equal(loaded.active, null);
    assert.equal(Soc2.revenueMult(loaded), 1);
  }
  const implied = Soc2.hydrate({ type2: true });
  assert.equal(implied.earned.type1, true);
  assert.equal(implied.earned.type2, true);
  assert.equal(Soc2.revenueMult(implied), 2.17);
  const dropped = Soc2.hydrate({ active: { id: 'type2', elapsed: 10, quip: 'no' } });
  assert.equal(dropped.active, null);
  assert.equal(dropped.earned.type1, false);
  const finished = Soc2.hydrate({ active: { id: 'type1', elapsed: 60, quip: 'screenshot of MFA enabled' } });
  assert.equal(finished.earned.type1, true);
  assert.equal(finished.active, null);
  const mid = Soc2.hydrate({
    earned: { type1: false, type2: false },
    active: { id: 'type1', elapsed: 12.24, quip: 'screenshot of MFA enabled' },
  });
  assert.equal(mid.active.id, 'type1');
  assert.equal(mid.active.elapsed, 12.24);
  const snap = Soc2.snapshot();
  assert.equal(snap.active.elapsed, 12.2);
  assert.equal(snap.v, 1);
  const back = Soc2.hydrate(snap);
  assert.equal(back.active.id, 'type1');
  assert.equal(back.active.quip, 'screenshot of MFA enabled');
  assert.equal(Soc2.serialize(), null);
});

test('the office wires the multiplier, the save, and the offline shell', () => {
  assert.match(play, /\/tycoon\/soc2\.js/);
  assert.match(play, /function soc2DealMult\(\)/);
  assert.match(play, /annexDealMult\(\) \* soc2DealMult\(\)/);
  assert.match(play, /TycoonSoc2\.hydrate\(p\.soc2\)/);
  assert.match(play, /p\.soc2 = soc2/);
  assert.match(play, /TycoonSoc2\.tickLive\(dt\)/);
  assert.match(play, /VARIANT\.id === 'beagle'/);
  assert.match(sw, /'\/tycoon\/soc2\.js'/);
  assert.doesNotMatch(src, /localStorage\.clear|removeItem\('startup-tycoon/);
});
