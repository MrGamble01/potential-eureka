const assert = require('node:assert/strict');
const test = require('node:test');
const Story = require('../games/pm-date/story.js');

function toChoice(state) {
  let guard = 0;
  while (state.phase !== 'choice' && state.phase !== 'done' && guard++ < 80) {
    state = Story.advance(state);
  }
  return state;
}

function play(ids, name) {
  let state = toChoice(Story.createGame(name || 'Sam'));
  for (const id of ids) {
    assert.equal(state.phase, 'choice', 'expected a choice before ' + id + ' (' + state.phase + ')');
    const before = state.meter;
    state = Story.choose(state, id);
    assert.notEqual(state.phase, 'choice');
    assert.ok(state.meter !== before || id === 'clause' || id === 'walk');
    state = toChoice(state);
  }
  return state;
}

test('every meeting offers two or three choices and a spoken scene', () => {
  assert.equal(Story.SCENES.length, 6);
  for (const scene of Story.SCENES) {
    assert.ok(scene.lines.length >= 5, scene.id + ' is too short');
    assert.ok(scene.choices.length >= 2 && scene.choices.length <= 3, scene.id);
    for (const choice of scene.choices) {
      assert.equal(typeof choice.delta, 'number');
      assert.ok(choice.say && choice.reaction);
    }
  }
  assert.ok(Story.ENDINGS.churn && Story.ENDINGS.lovers && Story.ENDINGS.renewed);
});

test('the meter names every stage on the way from enemies to lovers', () => {
  assert.equal(Story.stageFor(0).label, 'Enemies');
  assert.equal(Story.stageFor(16).label, 'Enemies');
  assert.equal(Story.stageFor(17).label, 'Rivals');
  assert.equal(Story.stageFor(33).label, 'Rivals');
  assert.equal(Story.stageFor(34).label, 'Frenemies');
  assert.equal(Story.stageFor(50).label, 'Frenemies');
  assert.equal(Story.stageFor(51).label, 'Allies');
  assert.equal(Story.stageFor(67).label, 'Allies');
  assert.equal(Story.stageFor(68).label, 'Crush');
  assert.equal(Story.stageFor(83).label, 'Crush');
  assert.equal(Story.stageFor(84).label, 'Lovers');
  assert.equal(Story.stageFor(100).label, 'Lovers');
  assert.equal(Story.START_METER, 14);
  assert.equal(Story.stageFor(Story.START_METER).label, 'Enemies');
});

test('a choice moves the meter by its delta and does not rewrite the previous state', () => {
  const state = toChoice(Story.createGame('Sam'));
  const own = Story.SCENES[0].choices.find((c) => c.id === 'own');
  const next = Story.choose(state, 'own');
  assert.equal(state.meter, Story.START_METER);
  assert.equal(state.phase, 'choice');
  assert.equal(next.meter, Story.START_METER + own.delta);
  assert.equal(next.phase, 'echo');
  assert.equal(Story.stageFor(next.meter).label, 'Rivals');
  assert.equal(Story.choose(state, 'not-a-line'), state);
  assert.equal(Story.choose(next, 'own'), next);
});

test('owning the outage is still in the room at the roadmap review', () => {
  let state = toChoice(Story.createGame('Sam'));
  state = Story.choose(state, 'own');
  state = Story.advance(state);
  assert.equal(state.phase, 'reaction');
  state = Story.advance(state);
  assert.equal(state.phase, 'line');
  assert.equal(Story.sceneKey(state), 'roadmap');
  assert.match(Story.present(state).text, /timeline/);
});

test('the auto-renewal clause churns before the second meeting', () => {
  const state = play(['clause']);
  assert.equal(state.ending, 'churn');
  assert.equal(state.phase, 'done');
  assert.equal(state.meter, 0);
  assert.equal(Story.placeLabel(state), 'Churned');
});

test('two cold answers after a cautious open also churn', () => {
  const state = play(['ask', 'later', 'screenshot']);
  assert.equal(state.ending, 'churn');
  assert.equal(state.meter, 0);
});

test('the warm path reaches lovers', () => {
  const state = play(['own', 'now', 'correct', 'whiteboard', 'bridge', 'stay'], 'Alex');
  assert.equal(state.ending, 'lovers');
  assert.equal(state.phase, 'done');
  assert.ok(state.meter >= Story.LOVERS_AT);
  assert.equal(Story.stageFor(state.meter).label, 'Lovers');
  assert.match(Story.present(state).text, /legal/);
  const named = Story.ENDINGS.lovers.lines.map((line) => line.text.split('{name}').join('Alex')).join(' ');
  assert.match(named, /Alex/);
});

test('a high meter still churns if the incident ends that way', () => {
  const state = play(['own', 'now', 'correct', 'whiteboard', 'bridge', 'walk']);
  assert.ok(Story.START_METER + 14 * 5 >= Story.LOVERS_AT);
  assert.equal(state.ending, 'churn');
  assert.equal(state.meter, 0);
});

test('the careful path renews without becoming lovers', () => {
  const state = play(['ask', 'theme', 'dm', 'notes', 'blog', 'writeup']);
  assert.equal(state.ending, 'renewed');
  assert.equal(state.phase, 'done');
  assert.ok(state.meter > 0 && state.meter < Story.LOVERS_AT);
  assert.equal(Story.placeLabel(state), 'Renewed');
});

test('one cold answer blocks lovers even if Thursday is still offered', () => {
  const state = play(['own', 'now', 'correct', 'whiteboard', 'allhands', 'stay']);
  assert.equal(state.ending, 'renewed');
  assert.equal(Story.stageFor(state.meter).label, 'Crush');
});

test('a name is trimmed, capped, and survives a save', () => {
  assert.equal(Story.cleanName('   '), 'Sam');
  assert.equal(Story.cleanName('A Very Long Product Name'), 'A Very Long Prod');
  const state = toChoice(Story.createGame('  Riley \n '));
  assert.equal(state.playerName, 'Riley');
  const saved = Story.snapshot(state);
  const back = Story.restore(JSON.parse(JSON.stringify(saved)));
  assert.equal(back.playerName, 'Riley');
  assert.equal(back.meter, state.meter);
  assert.equal(back.phase, 'choice');
  assert.equal(back.sceneIndex, 0);
  assert.equal(Story.restore({ v: 2, phase: 'line', meter: 10, sceneIndex: 0 }), null);
  assert.equal(Story.restore({ v: 1, phase: 'nope', meter: 10, sceneIndex: 0 }), null);
  assert.equal(Story.restore({ v: 1, phase: 'line', meter: 'twelve', sceneIndex: 0 }), null);
  assert.equal(Story.restore({ v: 1, phase: 'ending', meter: 10, sceneIndex: 0 }), null);
  const zeroed = Story.restore({ v: 1, phase: 'line', meter: 0, sceneIndex: 1 });
  assert.equal(zeroed.phase, 'done');
  assert.equal(zeroed.ending, 'churn');
});
