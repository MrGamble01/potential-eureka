/* Churn & Yearn — story state.
   Six meetings. Choices move a meter from Enemies to Lovers.
   A meter that hits zero, or a choice that ends the account, churns.
   The last meeting resolves Lovers at 84 or higher, otherwise Renewed.
   No DOM. The page and the node tests both load this file. */
(function (root) {
  var START_METER = 14;
  var LOVERS_AT = 84;

  var STAGES = [
    { id: 'enemies', label: 'Enemies', min: 0, blurb: 'They would like you gone.' },
    { id: 'rivals', label: 'Rivals', min: 17, blurb: 'Still a fight. Less of a firing.' },
    { id: 'frenemies', label: 'Frenemies', min: 34, blurb: 'The jokes have teeth, and also timing.' },
    { id: 'allies', label: 'Allies', min: 51, blurb: 'You are on the same side of the deck.' },
    { id: 'crush', label: 'Crush', min: 68, blurb: 'This is not in the success plan.' },
    { id: 'lovers', label: 'Lovers', min: 84, blurb: 'Thursday. No whiteboard.' }
  ];

  var SCENES = [
    {
      id: 'renewal',
      title: 'The renewal call',
      lines: [
        { speaker: 'narration', text: 'The renewal call starts two minutes early, which is how you know it is bad.' },
        { speaker: 'narration', text: 'Jordan Hale is already on camera. Their background is a blurred office and a plant that has given up.' },
        { speaker: 'jordan', mood: 'glare', text: 'Thanks for making time. My CFO named the deck Vendor Risk. My CEO forwarded it with no words, which is how this company screams.' },
        { speaker: 'jordan', mood: 'skeptical', text: 'Ninety days to renewal. Last quarter\'s outage is the first slide. Your logo is the second.' },
        { speaker: 'narration', text: 'Your notes say "open with partnership." Your notes have not met Jordan.' },
        { speaker: 'jordan', mood: 'tired', text: 'I\'m the champion on this account. That title means I get to explain you to a room that would like a simpler life.' },
        { speaker: 'jordan', mood: 'glare', text: 'So. Tell me why we should not churn.' }
      ],
      choices: [
        {
          id: 'own',
          delta: 14,
          label: 'Own the outage',
          youMood: 'soft',
          say: 'That page was ours. Here is the timeline, and here is the fix already shipped.',
          reactMood: 'surprised',
          reaction: 'Okay, {name}. That is not the call I built a deck for.'
        },
        {
          id: 'ask',
          delta: 6,
          label: 'Ask what a save looks like',
          youMood: 'neutral',
          say: 'Before I open a slide: what does a save look like, in your words?',
          reactMood: 'tired',
          reaction: 'A save looks like my champion not looking foolish at the QBR.'
        },
        {
          id: 'clause',
          delta: 0,
          label: 'Mention the auto-renewal',
          youMood: 'glare',
          say: 'The contract auto-renews. Legal can confirm the notice window.',
          ending: 'churn',
          reactMood: 'hurt',
          reaction: 'Then Legal can have you.'
        }
      ]
    },
    {
      id: 'roadmap',
      title: 'The roadmap review',
      lead: function (flags) {
        if (flags.renewal === 'own') {
          return [{ speaker: 'jordan', mood: 'soft', text: 'You sent the timeline before this meeting. I hate that I respect it.' }];
        }
        if (flags.renewal === 'ask') {
          return [{ speaker: 'jordan', mood: 'neutral', text: 'I wrote down what a save looks like. Try not to turn it into a theme.' }];
        }
        return [];
      },
      lines: [
        { speaker: 'narration', text: 'The roadmap is up. The column called Later has been Later since the last fiscal year.' },
        { speaker: 'jordan', mood: 'skeptical', text: 'My request has been in discovery so long it has a performance review.' },
        { speaker: 'jordan', mood: 'neutral', text: 'Three bullets. The export their ops team does by hand. The audit log security asked for in March. The alert that would have paged a human during the outage.' },
        { speaker: 'narration', text: 'Your backlog has forty-one items and a pet project named Insights 2.0 that nobody can define.' },
        { speaker: 'jordan', mood: 'glare', text: 'If this board is a graveyard, say so. I can churn with a clear conscience. I would prefer not to.' }
      ],
      choices: [
        {
          id: 'now',
          delta: 14,
          label: 'Put it in Now',
          youMood: 'smile',
          say: 'Now. Not a theme. Now. Insights 2.0 can discover itself.',
          reactMood: 'smile',
          reaction: 'Send me the diff before someone heroic puts it back.'
        },
        {
          id: 'theme',
          delta: 6,
          label: 'Give it a theme',
          youMood: 'neutral',
          say: 'We\'ll group this under Customer Love so it has a home.',
          reactMood: 'skeptical',
          reaction: 'A home is not a date. But it is more than I had this morning.'
        },
        {
          id: 'later',
          delta: -10,
          label: 'Take it offline',
          youMood: 'glare',
          say: 'Let\'s take this offline and circle back next sprint.',
          reactMood: 'glare',
          reaction: 'That sentence is why my CFO has a churn slide. I will be putting this meeting in the appendix.'
        }
      ]
    },
    {
      id: 'channel',
      title: 'The public channel',
      lead: function (flags) {
        if (flags.roadmap === 'now') {
          return [{ speaker: 'narration', text: 'Jordan is in the channel. The three bullets are at the top of the board, and somebody is already trying to rescue Insights 2.0.' }];
        }
        if (flags.roadmap === 'theme') {
          return [{ speaker: 'narration', text: 'Jordan is in the channel. The Customer Love swimlane has four heart emojis from sales and no owner.' }];
        }
        if (flags.roadmap === 'later') {
          return [{ speaker: 'narration', text: 'Jordan is in the channel. Someone pasted your "take this offline" into a thread titled with a single question mark.' }];
        }
        return [];
      },
      lines: [
        { speaker: 'narration', text: 'Standup runs long. An engineer says the export is a fast follow.' },
        { speaker: 'narration', text: 'Jordan\'s cursor appears. They do not speak. The cursor is a kind of speech.' },
        { speaker: 'jordan', mood: 'skeptical', text: 'In my world a fast follow is what you call a thing you do not intend to do, after the customer has left the meeting.' },
        { speaker: 'narration', text: 'The thread is public. Your skip-level is in it. So is half of support.' },
        { speaker: 'jordan', mood: 'glare', text: 'Your move, product.' }
      ],
      choices: [
        {
          id: 'correct',
          delta: 14,
          label: 'Correct the thread',
          youMood: 'neutral',
          say: 'Fast follow was the wrong name. The export is on the launch. I\'ll say it where the thread can see it.',
          reactMood: 'soft',
          reaction: 'Noted. I\'ll hold you to the thread, not the hallway.'
        },
        {
          id: 'dm',
          delta: 6,
          label: 'DM Jordan first',
          youMood: 'soft',
          say: 'That fast follow was not the plan. I\'m correcting it. I wanted you to hear it from me.',
          reactMood: 'skeptical',
          reaction: 'I believe you. The channel believes the channel. Fix it where they can see.'
        },
        {
          id: 'screenshot',
          delta: -10,
          label: 'Reply "per the roadmap"',
          youMood: 'glare',
          say: 'Per the roadmap.',
          reactMood: 'hurt',
          reaction: 'I have printed this. It is going in a folder I was hoping not to open.'
        }
      ]
    },
    {
      id: 'offsite',
      title: 'The offsite',
      lines: [
        { speaker: 'narration', text: 'The offsite is a hotel that has hosted better decisions. Conference room B smells like carpet and ambition.' },
        { speaker: 'narration', text: 'There is a bowl of apples, a whiteboard that ghosts last quarter\'s OKRs, and a mixer you are both invited to.' },
        { speaker: 'jordan', mood: 'tired', text: 'My VP wants me at the dinner. He wants a story where we are strategic, which means he wants me to stop mentioning the export.' },
        { speaker: 'jordan', mood: 'neutral', text: 'You can go be charming at him. I am going to stay here and draw how the work actually happens, because somebody should.' },
        { speaker: 'narration', text: 'Jordan picks up a marker. It dies immediately. They pick up another like this is a familiar grief.' }
      ],
      choices: [
        {
          id: 'whiteboard',
          delta: 14,
          label: 'Stay and map the work',
          youMood: 'soft',
          say: 'I\'ll stay. Walk me through the Tuesday the export eats.',
          reactMood: 'fond',
          reaction: 'Nobody from a vendor has ever stayed for the boring part.'
        },
        {
          id: 'notes',
          delta: 6,
          label: 'Cover dinner, send notes',
          youMood: 'smile',
          say: 'I\'ll cover the dinner. You\'ll have notes before dessert, and I\'ll keep the export in the story.',
          reactMood: 'smile',
          reaction: 'Notes before dessert is a love language. Do not make me say that out loud in this hotel.'
        },
        {
          id: 'dunk',
          delta: -10,
          label: 'Agree the export can wait',
          youMood: 'glare',
          say: 'Between us, the export is a fast follow. Jordan is close to it.',
          reactMood: 'hurt',
          reaction: 'I heard before the entrees. The marker is capped. The board is wiped.'
        }
      ]
    },
    {
      id: 'launch',
      title: 'Launch day',
      lines: [
        { speaker: 'narration', text: 'Launch day. The status page is green in the way status pages are green right before they are not.' },
        { speaker: 'narration', text: 'Jordan\'s team is the first tenant. Their admin is still provisioning seats. The blog post is loaded in another tab, cursor over Publish.' },
        { speaker: 'jordan', mood: 'glare', text: 'If you announce this before my team has logged in, I will learn about our success from LinkedIn, and I will churn out of spite.' },
        { speaker: 'jordan', mood: 'soft', text: 'I don\'t want to churn out of spite. I want to log in.' },
        { speaker: 'narration', text: 'The war room is a Slack channel and three people who have not eaten. Jordan is one of them.' }
      ],
      choices: [
        {
          id: 'bridge',
          delta: 14,
          label: 'First login, then you stay',
          youMood: 'soft',
          say: 'You first. I\'ll sit here until your team is actually in.',
          reactMood: 'fond',
          reaction: 'It works. I\'m not smiling for the channel. The camera is off. This one is for you.'
        },
        {
          id: 'blog',
          delta: 6,
          label: 'Let them try it, then post',
          youMood: 'smile',
          say: 'You try it. Then I\'ll post, and your team\'s name goes on the note as the reason it exists.',
          reactMood: 'soft',
          reaction: 'The team\'s name, not mine. Send me the draft. I have notes. I always have notes.'
        },
        {
          id: 'allhands',
          delta: -10,
          label: 'Announce it in the all-hands',
          youMood: 'glare',
          say: 'We shipped. Huge thanks to the account team for the partnership.',
          reactMood: 'glare',
          reaction: 'My admin is looking at a spinner. Take the slide down.'
        }
      ]
    },
    {
      id: 'incident',
      title: '11:47pm',
      lines: [
        { speaker: 'narration', text: '11:47pm. The pager is not a metaphor. The export job is stuck, and the status page has chosen a color.' },
        { speaker: 'narration', text: 'Jordan is already in the thread. One sentence: "Is this the thing from the QBR."' },
        { speaker: 'jordan', mood: 'tired', text: 'I\'m on. My VP is asleep, which is the best he has ever been at incident response.' },
        { speaker: 'jordan', mood: 'soft', text: 'Tell me the truth. Not the customer-ready truth. The one you say when the recording is off.' },
        { speaker: 'narration', text: 'The recording is off. The graph is not.' }
      ],
      choices: [
        {
          id: 'stay',
          delta: 16,
          label: 'Stay, then ask about Thursday',
          youMood: 'fond',
          say: 'I\'m here until it\'s green. And then, if you want, Thursday. Somewhere with no whiteboard.',
          reactMood: 'fond',
          reaction: 'Thursday. If you bring the timeline energy and not the slide energy. The graph goes green at 1:12. Neither of us hangs up.'
        },
        {
          id: 'writeup',
          delta: 6,
          label: 'Send a clean writeup',
          youMood: 'neutral',
          say: 'I\'ll run it straight and you\'ll have the writeup before you sleep. No spin.',
          reactMood: 'soft',
          reaction: 'That\'s the professional version of you. I like that version. I don\'t know what to do with the rest of it yet.'
        },
        {
          id: 'walk',
          delta: 0,
          label: 'Tell them to churn',
          youMood: 'hurt',
          say: 'If this is the bar, you should churn. I\'ll send the offboarding note.',
          ending: 'churn',
          reactMood: 'hurt',
          reaction: 'Then stop talking. I\'ll send the note myself.'
        }
      ]
    }
  ];

  var ENDINGS = {
    churn: {
      id: 'churn',
      title: 'Churned',
      lines: [
        { speaker: 'narration', text: 'The renewal does not renew.' },
        { speaker: 'narration', text: 'Procurement sends a note so polite it could be framed. The deck gets a new title: Lessons Learned.' },
        { speaker: 'jordan', mood: 'hurt', text: 'I didn\'t want a war. I wanted a partner who would say the true thing in the room.' },
        { speaker: 'narration', text: 'You still have the roadmap. The column called Now is full of work for a logo that left.' },
        { speaker: 'narration', text: 'Somewhere, Jordan is onboarding a different vendor. They will be difficult. That was never the problem.' }
      ]
    },
    lovers: {
      id: 'lovers',
      title: 'Lovers',
      lines: [
        { speaker: 'narration', text: 'Thursday is a booth in a place that does not have a projector.' },
        { speaker: 'jordan', mood: 'fond', text: 'I spent a year trying to churn you. This is an inconvenient outcome.' },
        { speaker: 'you', mood: 'smile', text: 'We can still put it in the QBR. Risk: feelings. Mitigation: dinner.' },
        { speaker: 'jordan', mood: 'smile', text: 'Do not put this in the QBR, {name}.' },
        { speaker: 'narration', text: 'Jordan\'s hand finds yours under the table. It is not a roadmap item, and it does not need a fast follow.' },
        { speaker: 'narration', text: 'The renewal was signed on Tuesday. This is the other signature. Nobody from legal is invited.' }
      ]
    },
    renewed: {
      id: 'renewed',
      title: 'Renewed',
      lines: [
        { speaker: 'narration', text: 'The contract comes back signed. Nobody mentions Thursday.' },
        { speaker: 'jordan', mood: 'soft', text: 'You did the work. I\'ll say that in the QBR, in a sentence my CFO cannot weaponize.' },
        { speaker: 'narration', text: 'Jordan brings a coffee to the business review and sits across the table, not beside you.' },
        { speaker: 'narration', text: 'Some renewals are only renewals. The meter knows the difference, and so do you.' },
        { speaker: 'narration', text: 'The next QBR is on the calendar. You accept it. You do not add a heart emoji. You think about it.' }
      ]
    }
  };

  function cleanName(name) {
    var s = String(name == null ? '' : name).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 16);
    return s || 'Sam';
  }

  function fill(text, name) {
    return String(text || '').split('{name}').join(name);
  }

  function clamp(n) {
    if (n < 0) return 0;
    if (n > 100) return 100;
    return n;
  }

  function stageFor(meter) {
    var m = clamp(Number(meter) || 0);
    var found = STAGES[0];
    for (var i = 0; i < STAGES.length; i++) {
      if (m >= STAGES[i].min) found = STAGES[i];
    }
    return { id: found.id, label: found.label, min: found.min, blurb: found.blurb };
  }

  function sceneAt(index) {
    return SCENES[index] || null;
  }

  function linesFor(state) {
    var scene = sceneAt(state.sceneIndex);
    if (!scene) return [];
    var lead = typeof scene.lead === 'function' ? scene.lead(state.flags || {}) : [];
    return lead.concat(scene.lines);
  }

  function decorate(line, state) {
    if (!line) return null;
    var who = line.speaker === 'you' ? state.playerName : line.speaker === 'jordan' ? 'Jordan' : '';
    return {
      speaker: line.speaker,
      mood: line.mood || 'neutral',
      text: fill(line.text, state.playerName),
      who: who
    };
  }

  function createGame(name) {
    return {
      v: 1,
      playerName: cleanName(name),
      sceneIndex: 0,
      lineIndex: 0,
      phase: 'line',
      meter: START_METER,
      flags: {},
      ending: null,
      echo: '',
      reaction: '',
      reactMood: 'neutral',
      youMood: 'neutral'
    };
  }

  function copy(state, patch) {
    var next = {
      v: 1,
      playerName: state.playerName,
      sceneIndex: state.sceneIndex,
      lineIndex: state.lineIndex,
      phase: state.phase,
      meter: state.meter,
      flags: state.flags,
      ending: state.ending,
      echo: state.echo,
      reaction: state.reaction,
      reactMood: state.reactMood,
      youMood: state.youMood
    };
    if (!patch) return next;
    Object.keys(patch).forEach(function (key) { next[key] = patch[key]; });
    return next;
  }

  function advance(state) {
    if (!state) return state;
    if (state.phase === 'echo') return copy(state, { phase: 'reaction' });
    if (state.phase === 'reaction') {
      if (state.ending) return copy(state, { phase: 'ending', lineIndex: 0 });
      return copy(state, {
        phase: 'line',
        sceneIndex: state.sceneIndex + 1,
        lineIndex: 0,
        echo: '',
        reaction: ''
      });
    }
    if (state.phase === 'line') {
      var lines = linesFor(state);
      if (state.lineIndex < lines.length - 1) return copy(state, { lineIndex: state.lineIndex + 1 });
      return copy(state, { phase: 'choice' });
    }
    if (state.phase === 'ending') {
      var endLines = ENDINGS[state.ending] ? ENDINGS[state.ending].lines : [];
      if (state.lineIndex < endLines.length - 1) return copy(state, { lineIndex: state.lineIndex + 1 });
      return copy(state, { phase: 'done' });
    }
    return state;
  }

  function choose(state, id) {
    if (!state || state.phase !== 'choice') return state;
    var scene = sceneAt(state.sceneIndex);
    if (!scene) return state;
    var choice = null;
    for (var i = 0; i < scene.choices.length; i++) {
      if (scene.choices[i].id === id) choice = scene.choices[i];
    }
    if (!choice) return state;
    var raw = state.meter + choice.delta;
    var flags = Object.assign({}, state.flags);
    flags[scene.id] = choice.id;
    var ending = null;
    var meter = clamp(raw);
    if (choice.ending === 'churn' || raw <= 0) {
      ending = 'churn';
      meter = 0;
    } else if (state.sceneIndex >= SCENES.length - 1) {
      ending = raw >= LOVERS_AT ? 'lovers' : 'renewed';
      meter = clamp(raw);
    }
    return copy(state, {
      phase: 'echo',
      meter: meter,
      flags: flags,
      ending: ending,
      echo: fill(choice.say, state.playerName),
      reaction: fill(choice.reaction, state.playerName),
      reactMood: choice.reactMood || 'neutral',
      youMood: choice.youMood || 'neutral',
      lineIndex: 0
    });
  }

  function present(state) {
    if (!state) return null;
    if (state.phase === 'echo') {
      return { speaker: 'you', mood: state.youMood || 'neutral', text: state.echo, who: state.playerName };
    }
    if (state.phase === 'reaction') {
      return { speaker: 'jordan', mood: state.reactMood || 'neutral', text: state.reaction, who: 'Jordan' };
    }
    if (state.phase === 'line') return decorate(linesFor(state)[state.lineIndex], state);
    if (state.phase === 'ending' || state.phase === 'done') {
      var lines = ENDINGS[state.ending] ? ENDINGS[state.ending].lines : [];
      var index = state.phase === 'done' ? lines.length - 1 : state.lineIndex;
      return decorate(lines[index], state);
    }
    return null;
  }

  function choices(state) {
    if (!state || state.phase !== 'choice') return [];
    var scene = sceneAt(state.sceneIndex);
    if (!scene) return [];
    return scene.choices.map(function (c, i) {
      return { id: c.id, label: c.label, index: i + 1 };
    });
  }

  function placeLabel(state) {
    if (!state) return '';
    if (state.ending && (state.phase === 'ending' || state.phase === 'done')) return ENDINGS[state.ending].title;
    var scene = sceneAt(state.sceneIndex);
    return scene ? scene.title : '';
  }

  function sceneKey(state) {
    if (!state) return 'title';
    if ((state.phase === 'ending' || state.phase === 'done') && state.ending) return state.ending;
    var scene = sceneAt(state.sceneIndex);
    return scene ? scene.id : 'title';
  }

  function meetingLabel(state) {
    if (!state) return '';
    if (state.phase === 'ending' || state.phase === 'done') return ENDINGS[state.ending].title;
    return 'Meeting ' + (state.sceneIndex + 1) + ' of ' + SCENES.length;
  }

  function snapshot(state) {
    if (!state) return null;
    return {
      v: 1,
      playerName: state.playerName,
      sceneIndex: state.sceneIndex,
      lineIndex: state.lineIndex,
      phase: state.phase,
      meter: state.meter,
      flags: Object.assign({}, state.flags),
      ending: state.ending,
      echo: state.echo || '',
      reaction: state.reaction || '',
      reactMood: state.reactMood || 'neutral',
      youMood: state.youMood || 'neutral'
    };
  }

  function restore(raw) {
    if (!raw || typeof raw !== 'object' || raw.v !== 1) return null;
    var phases = { line: 1, choice: 1, echo: 1, reaction: 1, ending: 1, done: 1 };
    if (!phases[raw.phase]) return null;
    var meter = Number(raw.meter);
    if (!isFinite(meter)) return null;
    var sceneIndex = raw.sceneIndex | 0;
    if (sceneIndex < 0 || sceneIndex >= SCENES.length) return null;
    var ending = raw.ending || null;
    if (ending && ending !== 'churn' && ending !== 'lovers' && ending !== 'renewed') return null;
    var phase = raw.phase;
    var meterN = clamp(meter);
    // A meeting cannot continue at zero. Treat a mid-scene save as churn.
    if (meterN <= 0 && phase !== 'ending' && phase !== 'done') {
      ending = 'churn';
      phase = 'done';
    }
    if ((phase === 'ending' || phase === 'done') && !ending) return null;
    var flags = {};
    if (raw.flags && typeof raw.flags === 'object') {
      SCENES.forEach(function (scene) {
        if (typeof raw.flags[scene.id] === 'string') flags[scene.id] = raw.flags[scene.id];
      });
    }
    var draft = {
      playerName: 'Sam',
      sceneIndex: sceneIndex,
      flags: flags
    };
    var pool = (phase === 'ending' || phase === 'done') ? ENDINGS[ending].lines : linesFor(draft);
    var lineIndex = raw.lineIndex | 0;
    if (lineIndex < 0) lineIndex = 0;
    if (pool.length && lineIndex >= pool.length) lineIndex = pool.length - 1;
    return {
      v: 1,
      playerName: cleanName(raw.playerName),
      sceneIndex: sceneIndex,
      lineIndex: lineIndex,
      phase: phase,
      meter: meterN,
      flags: flags,
      ending: ending,
      echo: String(raw.echo || ''),
      reaction: String(raw.reaction || ''),
      reactMood: typeof raw.reactMood === 'string' ? raw.reactMood : 'neutral',
      youMood: typeof raw.youMood === 'string' ? raw.youMood : 'neutral'
    };
  }

  var api = {
    START_METER: START_METER,
    LOVERS_AT: LOVERS_AT,
    STAGES: STAGES,
    SCENES: SCENES,
    ENDINGS: ENDINGS,
    createGame: createGame,
    advance: advance,
    choose: choose,
    present: present,
    choices: choices,
    stageFor: stageFor,
    placeLabel: placeLabel,
    sceneKey: sceneKey,
    meetingLabel: meetingLabel,
    snapshot: snapshot,
    restore: restore,
    cleanName: cleanName
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PmDateStory = api;
})(typeof window !== 'undefined' ? window : globalThis);
