const assert = require('node:assert/strict');
const test = require('node:test');
const story = require('../games/pm-date/story.js');

const LOVERS = ['own', 'three', 'cut', 'triage', 'rank', 'help', 'person', 'commit', 'coffee'];
const CHURN = ['jab', 'no', 'deflect', 'out', 'yes', 'vendor', 'leave'];
const NUKE = ['own', 'three', 'cut', 'triage', 'rank', 'help', 'person', 'nuke'];
const ALMOST = ['own', 'three', 'cut', 'triage', 'rank', 'help', 'joke', 'commit', 'coffee'];
const COLLEAGUES = ['own', 'three', 'cut', 'triage', 'rank', 'help', 'person', 'commit', 'retro'];
const STALL = ['own', 'three', 'vision', 'later', 'rank', 'vendor', 'leave', 'stall'];

test('the meter starts at enemies and the stage bands are in order', () => {
  const start = story.startState();
  assert.equal(start.meter, 8);
  assert.equal(story.stageFor(0).id, 'enemies');
  assert.equal(story.stageFor(15).id, 'enemies');
  assert.equal(story.stageFor(16).id, 'rivals');
  assert.equal(story.stageFor(32).id, 'rivals');
  assert.equal(story.stageFor(33).id, 'frenemies');
  assert.equal(story.stageFor(49).id, 'frenemies');
  assert.equal(story.stageFor(50).id, 'allies');
  assert.equal(story.stageFor(67).id, 'allies');
  assert.equal(story.stageFor(68).id, 'crush');
  assert.equal(story.stageFor(84).id, 'crush');
  assert.equal(story.stageFor(85).id, 'lovers');
  assert.equal(story.stageFor(100).id, 'lovers');
  assert.equal(story.stageFor(start.meter).label, 'Enemies');
  assert.deepEqual(story.STAGES.map((stage) => stage.label), [
    'Enemies', 'Rivals', 'Frenemies', 'Allies', 'Crush', 'Lovers',
  ]);
});

test('a loyal route ends as lovers and a hostile route churns', () => {
  const lovers = story.play(LOVERS);
  assert.equal(lovers.ending, 'lovers');
  assert.equal(lovers.meter, 88);
  assert.equal(story.stageFor(lovers.meter).id, 'lovers');
  assert.equal(lovers.flags.seen, true);
  assert.equal(lovers.flags.honest, true);
  assert.match(story.current(lovers).text, /offline/i);

  const churn = story.play(CHURN);
  assert.equal(churn.ending, 'churn');
  assert.equal(churn.meter, 0);
  assert.equal(churn.flags.burned, true);
  assert.match(story.current(churn).text, /churn/i);

  const nuke = story.play(NUKE);
  assert.equal(nuke.ending, 'churn');
  assert.equal(nuke.meter, 32);
  assert.equal(nuke.flags.burned, undefined);
});

test('the last choice can renew the account without becoming lovers', () => {
  const almost = story.play(ALMOST);
  assert.equal(almost.ending, 'almost');
  assert.equal(almost.meter, 84);
  assert.equal(story.stageFor(almost.meter).id, 'crush');

  const colleagues = story.play(COLLEAGUES);
  assert.equal(colleagues.ending, 'colleagues');
  assert.equal(colleagues.meter, 82);

  const stall = story.play(STALL);
  assert.equal(stall.ending, 'churn');
  assert.equal(stall.meter, 15);
  assert.match(story.current(stall).text, /churn/i);
});

test('choices move the meter without rewriting the previous state', () => {
  let state = story.startState();
  state = story.advance(state);
  assert.equal(story.current(state).choices.length, 3);
  const before = state.meter;
  const next = story.choose(state, 'own');
  assert.equal(state.meter, before);
  assert.equal(next.meter, before + 9);
  assert.equal(state.nodeId, 's1-ask');
  assert.notEqual(next.nodeId, state.nodeId);

  state.meter = 3;
  const floored = story.choose(state, 'jab');
  assert.equal(floored.meter, 0);
  assert.equal(state.meter, 3);

  state.meter = 97;
  const capped = story.choose(state, 'own');
  assert.equal(capped.meter, 100);
  assert.throws(() => story.choose(state, 'nope'), /unknown choice/);
  assert.throws(() => story.choose(story.startState(), 'own'), /no choices/);
});

test('a save round-trips and a bad save is ignored', () => {
  const lovers = story.play(LOVERS);
  const packed = story.pack(lovers);
  const back = story.unpack(packed);
  assert.equal(back.nodeId, lovers.nodeId);
  assert.equal(back.meter, 88);
  assert.equal(back.ending, 'lovers');
  assert.equal(back.flags.seen, true);
  assert.deepEqual(back.log, LOVERS);
  assert.equal(story.unpack(null), null);
  assert.equal(story.unpack({ v: 1, nodeId: 'missing', meter: 4 }), null);
  assert.equal(story.unpack({ v: 2, nodeId: 's1-open', meter: 8 }), null);
  const messy = story.unpack({ v: 1, nodeId: 's1-open', meter: 400, flags: { jabbed: 1, password: true }, log: ['own', 4] });
  assert.equal(messy.meter, 100);
  assert.equal(messy.flags.jabbed, true);
  assert.equal(messy.flags.password, undefined);
  assert.deepEqual(messy.log, ['own']);
});

test('every scene is reachable and every choice is a real fork', () => {
  const seen = new Set();
  const endings = new Set();
  function visit(state) {
    const key = state.nodeId + '|' + state.meter + '|' + story.FLAG_KEYS.map((flag) => state.flags[flag] ? 1 : 0).join('');
    if (seen.has(key)) return;
    seen.add(key);
    const node = story.current(state);
    assert.ok(node, state.nodeId);
    assert.ok(state.meter >= 0 && state.meter <= 100);
    if (node.ending) {
      endings.add(node.ending);
      return;
    }
    if (node.choices) {
      assert.ok(node.choices.length >= 2 && node.choices.length <= 3, node.id || state.nodeId);
      node.choices.forEach((choice) => {
        assert.equal(typeof choice.label, 'string');
        assert.ok(choice.label.length > 8);
        visit(story.choose(state, choice.id));
      });
      return;
    }
    const next = story.advance(state);
    assert.notEqual(next.nodeId, state.nodeId);
    visit(next);
  }
  visit(story.startState());
  const visitedNodes = new Set([...seen].map((key) => key.split('|')[0]));
  Object.keys(story.NODES).forEach((id) => {
    assert.ok(visitedNodes.has(id), 'unreachable ' + id);
  });
  assert.ok(endings.has('lovers'));
  assert.ok(endings.has('churn'));
  assert.ok(endings.has('colleagues'));
  assert.ok(endings.has('almost'));
  const defined = [];
  Object.values(story.NODES).forEach((node) => {
    (node.choices || []).forEach((choice) => defined.push(choice.id));
  });
  assert.equal(new Set(defined).size, defined.length);
});
