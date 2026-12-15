/* Take This Offline — story and relationship state.
   Pure data and functions. The page renders this; the node tests
   walk it. Meter runs 0–100. Stages are bands on that meter.
   Endings are nodes, not a hidden score check at the last click. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PmDate = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var STAGES = [
    { id: 'enemies', label: 'Enemies', min: 0 },
    { id: 'rivals', label: 'Rivals', min: 16 },
    { id: 'frenemies', label: 'Frenemies', min: 33 },
    { id: 'allies', label: 'Allies', min: 50 },
    { id: 'crush', label: 'Crush', min: 68 },
    { id: 'lovers', label: 'Lovers', min: 85 }
  ];

  var FLAG_KEYS = ['jabbed', 'overpromise', 'honest', 'bridge', 'seen', 'burned'];

  var TO_OFFSITE = {
    rules: [{ meterGte: 48, to: 's7-warm' }],
    else: 's7-cold'
  };

  var TO_QBR = {
    rules: [
      { flag: 'burned', to: 's8-lost' },
      { meterLt: 20, to: 's8-lost' }
    ],
    else: 's8-open'
  };

  var TO_HEART = {
    rules: [{ meterGte: 70, anyFlag: ['seen', 'bridge', 'honest'], to: 's9-heart' }],
    else: 's9-work'
  };

  var AFTER_STALL = {
    rules: [{ meterLt: 22, to: 'end-stall' }],
    else: 's9-open'
  };

  var AFTER_COFFEE = {
    rules: [{ meterGte: 85, to: 'end-lovers' }],
    else: 'end-almost'
  };

  var AFTER_YES = {
    rules: [{ flag: 'overpromise', to: 's5-yes-stack' }],
    else: 's5-yes'
  };

  function node(partial) {
    return partial;
  }

  var NODES = {
    's1-open': node({
      scene: 'Renewal call',
      place: 'Northwind · video',
      room: 'call',
      mood: 'cold',
      speaker: '',
      text: 'Nine days to renewal. Northwind’s champion added a guest to the call and labeled the tile “advisor.” The advisor works at Pinnacle. The fern in the corner is currently your most loyal stakeholder.',
      next: 's1-ask'
    }),
    's1-ask': node({
      scene: 'Renewal call',
      place: 'Northwind · video',
      room: 'call',
      mood: 'cold',
      speaker: 'Riley',
      text: 'Riley Voss. Pinnacle. Your NPS fell eleven points, the roadmap says “delight” where the Thursday export says “churn,” and I told Northwind to run a bake-off. I am, unfortunately, very good at this.',
      choices: [
        { id: 'own', delta: 9, label: 'Eleven points is real. Which workflow is walking out?', next: 's1-own' },
        { id: 'offline', delta: -3, label: 'Let’s take this offline.', next: 's1-offline' },
        { id: 'jab', delta: -8, flags: ['jabbed'], label: 'Pinnacle’s status page was red on Tuesday. I kept the screenshot.', next: 's1-jab' }
      ]
    }),
    's1-own': node({
      scene: 'Renewal call',
      place: 'Northwind · video',
      room: 'call',
      mood: 'wary',
      speaker: 'Riley',
      text: 'Warehouse exports. Thursdays. Ticket HW-1844 has been in triage since March, which is a long time for a number to stay on fire. I’m in the glass room at four. Bring an owner. Not a metaphor.',
      next: 's2-open'
    }),
    's1-offline': node({
      scene: 'Renewal call',
      place: 'Northwind · video',
      room: 'call',
      mood: 'cold',
      speaker: 'Riley',
      text: '“Offline” is where roadmaps go to become a follow-up nobody owns. I’m still in the glass room at four. If you bring a slide titled synergy, the fern gets my proxy.',
      next: 's2-open'
    }),
    's1-jab': node({
      scene: 'Renewal call',
      place: 'Northwind · video',
      room: 'call',
      mood: 'cold',
      speaker: 'Riley',
      text: 'Riley does not blink. “And you still lost the export. See you at four. Bring an owner, not a screenshot of my worst Tuesday.”',
      next: 's2-open'
    }),

    's2-open': node({
      scene: 'The offline',
      place: 'Glass room · 4:00',
      room: 'hall',
      mood: 'wary',
      speaker: '',
      text: 'Four o’clock. One table, one sad fern, and Riley with a laptop that is actually closed, which is either a courtesy or a trap. A printed filter slides across the wood.',
      next: 's2-ask'
    }),
    's2-ask': node({
      scene: 'The offline',
      place: 'Glass room · 4:00',
      room: 'hall',
      mood: 'wary',
      speaker: 'Riley',
      text: 'Forty-seven tickets. I titled the filter “Northwind, before they leave.” Priority is a mood ring. Half of these say critical, due yesterday, owner TBD. Pick a life.',
      choices: [
        { id: 'three', delta: 8, label: 'Three of these before renewal. Help me pick the ones that stop the churn.', next: 's2-three' },
        { id: 'all', delta: -6, flags: ['overpromise'], label: 'We’ll pull the whole list into the sprint. I’ll make it work.', next: 's2-all' },
        { id: 'no', delta: -4, label: 'That’s a backlog, not a negotiation.', next: 's2-no' }
      ]
    }),
    's2-three': node({
      scene: 'The offline',
      place: 'Glass room · 4:00',
      room: 'hall',
      mood: 'amused',
      speaker: 'Riley',
      text: 'Riley uncaps a pen like it owes them money. “Fine. Three. If you say circle back, I am leaving the fern in charge of procurement.” The pen taps HW-1844, a permissions bug, and the export that emails a spreadsheet to a human named Pat.',
      next: 's3-open'
    }),
    's2-all': node({
      scene: 'The offline',
      place: 'Glass room · 4:00',
      room: 'hall',
      mood: 'cold',
      speaker: 'Riley',
      text: '“I’ll make it work” is how my last vendor became a case study. Riley doesn’t take the list back. They also don’t look impressed, which is its own status: blocked, on you.',
      next: 's3-open'
    }),
    's2-no': node({
      scene: 'The offline',
      place: 'Glass room · 4:00',
      room: 'hall',
      mood: 'cold',
      speaker: 'Riley',
      text: 'Riley stands. “Then I’ll rank them without you and send the top three to your VP. Your call whether your name is on the email, or only in the ‘cc for visibility’ graveyard.”',
      next: 's3-open'
    }),

    's3-open': node({
      scene: 'Roadmap review',
      place: 'Harbor · the wall',
      room: 'roadmap',
      mood: 'wary',
      speaker: '',
      text: 'The roadmap wall is a crime scene of stickies. Someone has written “Q3: platform” in a handwriting that believed in itself. Confidence is a doodle of a sun. Riley reads it aloud the way a doctor reads a very bad chart.',
      next: 's3-ask'
    }),
    's3-ask': node({
      scene: 'Roadmap review',
      place: 'Harbor · the wall',
      room: 'roadmap',
      mood: 'amused',
      speaker: 'Riley',
      text: '“Sunny is not a status. Platform is not a promise. Who is on the hook when Northwind’s Thursday job dies again — the sun?” They look at you, not the wall. “Give me a quarter I could defend in a QBR without wanting to lie down on the carpet.”',
      choices: [
        { id: 'cut', delta: 9, flags: ['honest'], label: 'Kill sunny. Q3 is the export, a named owner, and a date I’ll miss in public if I have to.', next: 's3-cut' },
        { id: 'vision', delta: 2, label: 'The platform bet is what makes the export boring next year.', next: 's3-vision' },
        { id: 'deflect', delta: -5, label: 'The dates are in the appendix.', next: 's3-deflect' }
      ]
    }),
    's3-cut': node({
      scene: 'Roadmap review',
      place: 'Harbor · the wall',
      room: 'roadmap',
      mood: 'soft',
      speaker: 'Riley',
      text: 'Riley peels the sun sticky off the wall and sticks it to the fern. “There. Promoted to photosynthesis.” They write a date under the export, then their own initials, small. “I’ll stop telling them to bake you off if this date survives contact with your standup.”',
      next: 's4-open'
    }),
    's3-vision': node({
      scene: 'Roadmap review',
      place: 'Harbor · the wall',
      room: 'roadmap',
      mood: 'wary',
      speaker: 'Riley',
      text: '“Next year is a lovely country. Northwind renews in nine days.” Riley leaves the sun where it is. “I’ll put ‘platform’ in the risk column and you can be mad at me in a parking lot later. It’s a very popular parking lot.”',
      next: 's4-open'
    }),
    's3-deflect': node({
      scene: 'Roadmap review',
      place: 'Harbor · the wall',
      room: 'roadmap',
      mood: 'cold',
      speaker: 'Riley',
      text: '“Appendix is where the truth goes to be technically available.” Riley photographs the wall. “I’m sending this to Dana with no caption. Captions are how PMs apologize for the picture.”',
      next: 's4-open'
    }),

    's4-open': node({
      scene: 'Standup',
      place: 'Morning · the bridge',
      room: 'standup',
      mood: 'wary',
      speaker: '',
      text: 'Standup. Riley is in a tile labeled “guest (do not add to the sprint).” Priya types, in the chat everyone can see, “why is the competitor here.” Nobody answers. The export failed again at 6:12 a.m. The ticket still says user error.',
      next: 's4-ask'
    }),
    's4-ask': node({
      scene: 'Standup',
      place: 'Morning · the bridge',
      room: 'standup',
      mood: 'amused',
      speaker: 'Riley',
      text: 'Riley unmutes, which in this company is an act of violence. “The user was me. I rewrote the repro so a person could follow it without a vision quest. I am not joining your sprint. I am standing in it until somebody owns Thursday.”',
      choices: [
        { id: 'triage', delta: 8, label: 'Pull it to the top. Riley stays for triage. Everyone else, normal standup.', next: 's4-triage' },
        { id: 'later', delta: -2, label: 'Thanks. We’ll take it offline after standup.', next: 's4-later' },
        { id: 'out', delta: -7, label: 'This standup is internal. I’ll send notes.', next: 's4-out' }
      ]
    }),
    's4-triage': node({
      scene: 'Standup',
      place: 'Morning · the bridge',
      room: 'standup',
      mood: 'soft',
      speaker: 'Riley',
      text: 'Priya sighs the sigh of an engineer who has been understood. Riley stays through triage and does not pitch Pinnacle once, which from them is practically a love letter. They drop a single comment on the ticket: “repro holds. thank you.” No emoji. You feel the emoji anyway.',
      next: 's5-open'
    }),
    's4-later': node({
      scene: 'Standup',
      place: 'Morning · the bridge',
      room: 'standup',
      mood: 'wary',
      speaker: 'Riley',
      text: '“Offline again.” Riley’s camera stays on for one polite second. “I’ll be in the notes, then. Notes are where champions go to read about the work.” The tile goes dark. Priya posts a skull.',
      next: 's5-open'
    }),
    's4-out': node({
      scene: 'Standup',
      place: 'Morning · the bridge',
      room: 'standup',
      mood: 'hurt',
      speaker: 'Riley',
      text: 'Riley leaves without a speech, which is worse. The chat acquires a new message from a Northwind address you do not recognize: “heard the guest got bounced. flagging for Dana.” Your standup is now a stakeholder incident. Congratulations.',
      next: 's5-open'
    }),

    's5-open': node({
      scene: 'The sheet',
      place: 'Riley’s follow-up',
      room: 'sheet',
      mood: 'amused',
      speaker: '',
      text: 'The follow-up is a sheet with columns for revenue at risk, workaround pain, and “will the champion look foolish if this slips.” That last column is blank except for one row, HW-1844, where Riley has typed “yes” and then, after a space, “don’t.”',
      next: 's5-ask'
    }),
    's5-ask': node({
      scene: 'The sheet',
      place: 'Riley’s follow-up',
      room: 'sheet',
      mood: 'wary',
      speaker: 'Riley',
      text: '“Dana will ask me to read this in the QBR like it’s a bedtime story. I can rank it by churn, or I can rank it by whoever yelled most recently. Yelling has a strong backlog. Churn has a number. Your product, your funeral, your sort.”',
      choices: [
        { id: 'rank', delta: 8, label: 'Sort by revenue at risk. Working session, not a wish list.', next: 's5-rank' },
        { id: 'column', delta: 4, label: 'Add effort. We’ll meet in the middle.', next: 's5-column' },
        { id: 'yes', delta: -8, label: 'Approved. Drop them in the sprint.', next: AFTER_YES }
      ]
    }),
    's5-rank': node({
      scene: 'The sheet',
      place: 'Riley’s follow-up',
      room: 'sheet',
      mood: 'soft',
      speaker: 'Riley',
      text: 'Riley sorts the sheet, deletes three rows that were vibes, and highlights four that are money. “Middle is where both of us get to say we collaborated while the account leaves.” They hover on the foolish column, then clear it. “I’ll look foolish with you. Briefly. Don’t make it a lifestyle.”',
      next: 's6-open'
    }),
    's5-column': node({
      scene: 'The sheet',
      place: 'Riley’s follow-up',
      room: 'sheet',
      mood: 'wary',
      speaker: 'Riley',
      text: '“Effort.” Riley adds the column and fills it in faster than your team would. “Fine. Middle it is. If the middle is still ‘we’ll see’ by Friday, I’m renaming this tab to a eulogy.”',
      next: 's6-open'
    }),
    's5-yes': node({
      scene: 'The sheet',
      place: 'Riley’s follow-up',
      room: 'sheet',
      mood: 'cold',
      speaker: 'Riley',
      text: '“Approved is not a plan. Approved is a feeling.” Riley stares at the sprint like it insulted their mother. “I’ll tell Dana you said yes to everything. Dana likes yes. Dana also likes vendors who are still employed in September.”',
      next: 's6-open'
    }),
    's5-yes-stack': node({
      scene: 'The sheet',
      place: 'Riley’s follow-up',
      room: 'sheet',
      mood: 'cold',
      speaker: 'Riley',
      text: '“You already promised the printed list. Now you’ve promised the sheet. At this point the sprint is a folk tale.” Riley doesn’t smile. “I kept both promises in a folder called ‘do not let them say this out loud.’”',
      next: 's6-open'
    }),

    's6-open': node({
      scene: 'Late-night incident',
      place: '02:14 · the bridge',
      room: 'incident',
      mood: 'hurt',
      speaker: '',
      text: '02:14. Northwind’s export is down. The bridge has fourteen people and one useful sentence, and Priya already said it. Pinnacle’s status page is green. Someone on their side has drafted “we’re here if you need a landing spot.” Riley is in the channel, typing in full sentences, and has not sent the landing spot.',
      next: 's6-ask'
    }),
    's6-ask': node({
      scene: 'Late-night incident',
      place: '02:14 · the bridge',
      room: 'incident',
      mood: 'hurt',
      speaker: 'Riley',
      text: 'A direct message, not the bridge. “Dana is awake. I can tell them the truth, a metaphor, or that it’s the warehouse vendor and nobody here has ever met a server. I know which one keeps my job pretty. I am asking which one you can live with in the morning.”',
      choices: [
        { id: 'truth', delta: 12, flags: ['honest'], label: 'Here’s the real status. No spin. I’ll post it to the customer myself.', next: 's6-truth' },
        { id: 'help', delta: 10, flags: ['bridge'], label: 'Help me write the note. You know what they’ll believe.', next: 's6-help' },
        { id: 'vendor', delta: -10, burnIf: 'jabbed', label: 'It’s the warehouse vendor. Not us.', next: 's6-vendor' }
      ]
    }),
    's6-truth': node({
      scene: 'Late-night incident',
      place: '02:14 · the bridge',
      room: 'incident',
      mood: 'soft',
      speaker: 'Riley',
      text: 'You post the real status: failed job, bad retry, owner, next update at 3:00. Riley quotes it to Dana with four words. “This is the one.” They do not attach the Pinnacle draft. At 3:06 the job recovers. Riley sends you, privately, “status pages are a love language. don’t get weird about it.”',
      next: TO_OFFSITE
    }),
    's6-help': node({
      scene: 'Late-night incident',
      place: '02:14 · the bridge',
      room: 'incident',
      mood: 'soft',
      speaker: 'Riley',
      text: 'You write it together. Riley cuts two adjectives and one apology that wasn’t an apology. The note says what broke, who is on it, and when you’ll say more. Dana replies “ok” which, from Dana, is a parade. Riley’s last line to you is “we can go back to being enemies at a reasonable hour.”',
      next: TO_OFFSITE
    }),
    's6-vendor': node({
      scene: 'Late-night incident',
      place: '02:14 · the bridge',
      room: 'incident',
      mood: 'hurt',
      speaker: 'Riley',
      text: 'Riley sends Dana your sentence and nothing else. Then, to you: “The vendor’s status is green too. I checked, because I am annoying on purpose.” The landing-spot draft stays unsent. So does any warmth. The job recovers at 3:40. The trust does not clock back in.',
      next: TO_OFFSITE
    }),

    's7-warm': node({
      scene: 'Offsite',
      place: 'Hotel conference B',
      room: 'offsite',
      mood: 'soft',
      speaker: 'Riley',
      text: 'The joint offsite smells like carpet and complimentary pens. The agenda says alignment. Riley has drawn a tiny coffin next to the word. After the fire drill that is somehow also a happy hour, they stay. “I got good at churn because staying meant defending roadmaps I didn’t believe. I’m tired of being the person who leaves.”',
      choices: [
        { id: 'person', delta: 12, flags: ['seen'], label: 'Then don’t leave this one. Not as their champion. As yourself.', next: 's7-person' },
        { id: 'joke', delta: 8, flags: ['seen'], label: 'We can park feelings in the lot and never take them offline.', next: 's7-joke' },
        { id: 'pm', delta: 3, label: 'If you want to stay, I need the top three risks in writing.', next: 's7-pm' }
      ]
    }),
    's7-person': node({
      scene: 'Offsite',
      place: 'Hotel conference B',
      room: 'offsite',
      mood: 'fond',
      speaker: 'Riley',
      text: 'Riley looks at the coffin doodle like it has become embarrassing. “As myself I am a person who will still argue with your sunny stickies.” A pause. “I also want the export to live, and I want to be in the room when it does, and I am not putting that in a risk register. Dana doesn’t get that slide.”',
      next: TO_QBR
    }),
    's7-joke': node({
      scene: 'Offsite',
      place: 'Hotel conference B',
      room: 'offsite',
      mood: 'amused',
      speaker: 'Riley',
      text: 'Riley laughs, short, like it escaped. “Feelings in the parking lot. Very on-brand. Very cowardly. I respect it.” They pocket the pen. “I’ll still be at the QBR. Try not to introduce me as a dependency.”',
      next: TO_QBR
    }),
    's7-pm': node({
      scene: 'Offsite',
      place: 'Hotel conference B',
      room: 'offsite',
      mood: 'wary',
      speaker: 'Riley',
      text: '“Of course you asked for a document.” Riley writes three risks on the agenda, tears the strip off, and slides it over. “There. I’m a stakeholder again. It was nice being a person for ninety seconds.” The strip is accurate. It is also a door, gently closed.',
      next: TO_QBR
    }),
    's7-cold': node({
      scene: 'Offsite',
      place: 'Hotel conference B',
      room: 'offsite',
      mood: 'cold',
      speaker: 'Riley',
      text: 'The offsite is a hotel conference room and a bowl of mints nobody trusts. Riley keeps the laptop between you like a seatbelt. “This is still a renewal. Don’t make it a vibe. Vibes don’t survive a QBR with Dana.”',
      choices: [
        { id: 'respect', delta: 6, label: 'Agreed. Three risks, one owner each. No vibe.', next: 's7-respect' },
        { id: 'push', delta: -4, label: 'A vibe is what your bake-off has been since the first call.', next: 's7-push' },
        { id: 'leave', delta: -2, label: 'Then I’ll see you at the QBR.', next: 's7-leave' }
      ]
    }),
    's7-respect': node({
      scene: 'Offsite',
      place: 'Hotel conference B',
      room: 'offsite',
      mood: 'wary',
      speaker: 'Riley',
      text: 'Riley nods once, professional, almost kind. “Three risks. I’ll even say your name without the word ‘unfortunately.’” They mean it as a concession. It lands as one.',
      next: TO_QBR
    }),
    's7-push': node({
      scene: 'Offsite',
      place: 'Hotel conference B',
      room: 'offsite',
      mood: 'cold',
      speaker: 'Riley',
      text: '“The bake-off is my job.” Riley closes the laptop with the care of someone not slamming a door. “If you wanted a vibe you should have brought a date that wasn’t ‘TBD.’ I’ll see you when Dana asks me to pick a winner.”',
      next: TO_QBR
    }),
    's7-leave': node({
      scene: 'Offsite',
      place: 'Hotel conference B',
      room: 'offsite',
      mood: 'cold',
      speaker: 'Riley',
      text: '“Fine.” Riley is already standing. “QBR. Don’t be late, and don’t open with a screenshot of my company. We’ve done that bit.” The mints remain, uneaten, a monument to alignment.',
      next: TO_QBR
    }),

    's8-lost': node({
      scene: 'QBR',
      place: 'Northwind · the long table',
      room: 'qbr',
      mood: 'hurt',
      speaker: 'Riley',
      ending: 'churn',
      epilogue: 'Northwind churns. Riley sends a calendar decline and a very professional note that does not say goodbye.',
      text: 'The QBR. Dana asks for one sentence. Riley looks at the table, not at you. “Go. Harbor had nine days and spent them on adjectives, screenshots, or somebody else’s outage. I’m not putting my name on a renewal I can’t explain.” Northwind churns. The bake-off becomes the contract, and you are the case study.'
    }),
    's8-open': node({
      scene: 'QBR',
      place: 'Northwind · the long table',
      room: 'qbr',
      mood: 'wary',
      speaker: 'Riley',
      text: 'Dana has a pen and no patience. “Riley. Stay or go. One sentence.” Riley doesn’t look at Pinnacle’s empty chair. “Stay. On three commitments, written down, with owners. Kill the bake-off.” Dana looks at you like you are the rest of the sentence.',
      choices: [
        { id: 'commit', delta: 8, label: 'Three things, named owners, dates I’ll say out loud. The rest of the sheet is a no.', next: 's8-commit' },
        { id: 'stall', delta: -6, label: 'We’ll take the commitments offline and confirm Monday.', next: AFTER_STALL },
        { id: 'nuke', delta: -40, label: 'We’re done negotiating with a competitor in the room.', next: 's8-nuke' }
      ]
    }),
    's8-commit': node({
      scene: 'QBR',
      place: 'Northwind · the long table',
      room: 'qbr',
      mood: 'fond',
      speaker: 'Riley',
      text: 'You name the export, the owner, and the date. You say no to the other forty-four without apologizing to the air. Dana writes it down, which is Dana for belief. Riley’s shoulders drop a centimeter. “I’ll send the kill note on the bake-off. Try not to make me look like a romantic about it.”',
      next: 's9-open'
    }),
    's8-nuke': node({
      scene: 'QBR',
      place: 'Northwind · the long table',
      room: 'qbr',
      mood: 'hurt',
      speaker: 'Riley',
      ending: 'churn',
      epilogue: 'You made it a turf war in front of the VP. The account churns before the fern can be watered.',
      text: 'The room goes quiet in the specific way of a deal dying. Riley closes their notebook. “Then go negotiate with yourself.” Dana thanks everyone for their time, which is a eulogy. Pinnacle’s paper is on the table before you reach the elevator. Northwind churns. You did that one personally.'
    }),

    's9-open': node({
      scene: 'Launch day',
      place: 'Harbor lobby',
      room: 'launch',
      mood: 'amused',
      speaker: '',
      text: 'Launch day. The Thursday export finishes in four minutes instead of forty. Somebody has taped the sun sticky to the monitor and given it a tiny funeral. Priya posts “it shipped” and then, grudgingly, “the guest was right.” Procurement has already cried twice, which legal is choosing to call joy.',
      next: 's9-line'
    }),
    's9-line': node({
      scene: 'Launch day',
      place: 'Harbor lobby',
      room: 'launch',
      mood: 'fond',
      speaker: 'Riley',
      text: 'Riley is in the lobby. No laptop. No bake-off. “Northwind signed. I told Dana the three promises were real, and I told Pinnacle I was taking the afternoon, and both of those sentences were true, which has thrown my whole brand into crisis.”',
      next: TO_HEART
    }),
    's9-heart': node({
      scene: 'Launch day',
      place: 'Harbor lobby',
      room: 'launch',
      mood: 'fond',
      speaker: 'Riley',
      text: 'They stay after the lobby empties, hands in pockets, suddenly bad at this. “The next sync is on the calendar as a QBR pre-read. That is a lie. I would like it to be a lie we both enjoy. Or we can keep pretending this was a very intense procurement exercise. I’m told those happen.”',
      choices: [
        { id: 'coffee', delta: 8, label: 'The launch note can wait. Coffee. No laptops. No agenda.', next: AFTER_COFFEE },
        { id: 'retro', delta: 2, label: 'Ship the retro. Then a real 1:1, on the work calendar.', next: 'end-retro' },
        { id: 'proc', delta: -4, label: 'Loop procurement before anyone celebrates.', next: 'end-proc' }
      ]
    }),
    's9-work': node({
      scene: 'Launch day',
      place: 'Harbor lobby',
      room: 'launch',
      mood: 'amused',
      speaker: 'Riley',
      ending: 'colleagues',
      epilogue: 'The account renews. Riley shakes your hand like a person who might have said something else, and doesn’t.',
      text: 'Riley holds out a hand. Professional. Warm at the edges, if you know where to look. “See you at the next QBR. Try not to write sunny on anything I have to defend.” Northwind stays. The two of you stay colleagues, which is a kind of win, and not the one the fern was rooting for.'
    }),

    'end-lovers': node({
      scene: 'After',
      place: 'Off the calendar',
      room: 'launch',
      mood: 'fond',
      speaker: 'Riley',
      ending: 'lovers',
      epilogue: 'The renewal closed. The 1:1 moved off the work calendar. Procurement was not invited.',
      text: 'Coffee happens, with no slides and no status page. Riley kisses you once, quick, beside the launch banner, after checking the lobby camera is pointed at a ficus. “Monday we can be a vendor and a champion again,” they say. “Tonight let’s take the rest of it offline.” Enemies, then rivals, then this. The account stays. So do they.'
    }),
    'end-almost': node({
      scene: 'After',
      place: 'Harbor lobby',
      room: 'launch',
      mood: 'soft',
      speaker: 'Riley',
      ending: 'almost',
      epilogue: 'Close. The renewal is real. The sentence they almost said is still in the parking lot.',
      text: 'Riley smiles like a person who walked up to the line and left a sticky note on it. “Monday. A real 1:1. Bring the export numbers and… not only the export numbers.” They don’t kiss you. They also don’t leave. Crush, filed under follow-up. You can still miss it if you write sunny on the invite.'
    }),
    'end-retro': node({
      scene: 'After',
      place: 'Harbor lobby',
      room: 'launch',
      mood: 'amused',
      speaker: 'Riley',
      ending: 'colleagues',
      epilogue: 'You shipped the retro and kept the feeling on the work calendar. Respectable. Cowardly. Very on-brand.',
      text: '“Retro first. Romance never,” Riley says, and it is almost a joke. The 1:1 lands on the calendar with an agenda, because of course it does. Northwind renews. You and Riley become the kind of allies who remember the incident and do not talk about the lobby. The fern withholds comment.'
    }),
    'end-proc': node({
      scene: 'After',
      place: 'Harbor lobby',
      room: 'launch',
      mood: 'wary',
      speaker: 'Riley',
      ending: 'colleagues',
      epilogue: 'Procurement was looped. The moment was not. The contract survived anyway.',
      text: 'Procurement joins the thread before the coffee can exist. Riley cc’s them with immaculate manners and a face like a closed ticket. “Correct priority,” they say, which is praise and a door. The renewal is clean. The two of you are stakeholders again. It is fine. It is not the story.'
    }),
    'end-stall': node({
      scene: 'QBR',
      place: 'Northwind · the long table',
      room: 'qbr',
      mood: 'hurt',
      speaker: 'Riley',
      ending: 'churn',
      epilogue: 'Monday never comes. “Let’s confirm offline” was the last feature you shipped.',
      text: '“Monday” hits the room like a dropped laptop. Dana caps the pen. Riley doesn’t rescue you. “I can’t ask them to wait on a sentence you wouldn’t say today.” The follow-up you scheduled is declined overnight. By lunch Northwind has churned, politely, with a note that thanks you for the partnership. The bake-off won by forfeit.'
    })
  };

  function clamp(n) {
    n = Math.round(Number(n) || 0);
    if (n < 0) return 0;
    if (n > 100) return 100;
    return n;
  }

  function stageFor(meter) {
    var stage = STAGES[0];
    var value = clamp(meter);
    for (var i = 0; i < STAGES.length; i++) {
      if (value >= STAGES[i].min) stage = STAGES[i];
    }
    return stage;
  }

  function ruleMatches(state, rule) {
    if (rule.flag && !state.flags[rule.flag]) return false;
    if (rule.meterLt != null && !(state.meter < rule.meterLt)) return false;
    if (rule.meterGte != null && !(state.meter >= rule.meterGte)) return false;
    if (rule.anyFlag && !rule.anyFlag.some(function (flag) { return !!state.flags[flag]; })) return false;
    return true;
  }

  function resolveNext(state, next) {
    if (typeof next === 'string') return next;
    if (!next || !next.rules) throw new Error('bad next');
    for (var i = 0; i < next.rules.length; i++) {
      if (ruleMatches(state, next.rules[i])) return next.rules[i].to;
    }
    if (!next.else) throw new Error('no else');
    return next.else;
  }

  function blank() {
    return { nodeId: 's1-open', meter: 8, flags: {}, log: [], ending: null };
  }

  function clone(state) {
    var flags = {};
    FLAG_KEYS.forEach(function (key) {
      if (state.flags && state.flags[key]) flags[key] = true;
    });
    return {
      nodeId: state.nodeId,
      meter: clamp(state.meter),
      flags: flags,
      log: (state.log || []).slice(),
      ending: state.ending || null
    };
  }

  function land(state, id) {
    if (!NODES[id]) throw new Error('missing node ' + id);
    state.nodeId = id;
    state.ending = NODES[id].ending || null;
    return state;
  }

  function startState() {
    return blank();
  }

  function advance(state) {
    var node = NODES[state.nodeId];
    if (!node || node.ending || node.choices) return state;
    var next = clone(state);
    return land(next, resolveNext(next, node.next));
  }

  function choose(state, choiceId) {
    var node = NODES[state.nodeId];
    if (!node || !node.choices) throw new Error('no choices at ' + (state && state.nodeId));
    var choice = null;
    for (var i = 0; i < node.choices.length; i++) {
      if (node.choices[i].id === choiceId) choice = node.choices[i];
    }
    if (!choice) throw new Error('unknown choice ' + choiceId);
    var next = clone(state);
    next.meter = clamp(next.meter + (choice.delta || 0));
    (choice.flags || []).forEach(function (flag) { next.flags[flag] = true; });
    if (choice.burnIf && next.flags[choice.burnIf]) next.flags.burned = true;
    next.log = next.log.concat(choice.id);
    return land(next, resolveNext(next, choice.next));
  }

  function play(ids) {
    var state = startState();
    var cursor = 0;
    for (var n = 0; n < 80 && !state.ending; n++) {
      var node = NODES[state.nodeId];
      if (!node) throw new Error('missing ' + state.nodeId);
      if (node.choices) {
        var id = ids[cursor++];
        if (!id) throw new Error('needed a choice at ' + state.nodeId);
        state = choose(state, id);
      } else {
        var before = state.nodeId;
        state = advance(state);
        if (state.nodeId === before) throw new Error('stuck at ' + before);
      }
    }
    if (!state.ending) throw new Error('no ending from ' + ids.join(','));
    if (cursor !== ids.length) throw new Error('unused choices at ' + state.nodeId);
    return state;
  }

  function pack(state) {
    return {
      v: 1,
      nodeId: state.nodeId,
      meter: clamp(state.meter),
      flags: clone(state).flags,
      log: (state.log || []).slice(),
      ending: state.ending || null
    };
  }

  function unpack(raw) {
    if (!raw || raw.v !== 1 || !NODES[raw.nodeId]) return null;
    var flags = {};
    FLAG_KEYS.forEach(function (key) {
      if (raw.flags && raw.flags[key]) flags[key] = true;
    });
    var log = Array.isArray(raw.log) ? raw.log.filter(function (item) { return typeof item === 'string'; }).slice(0, 40) : [];
    var ending = NODES[raw.nodeId].ending || null;
    return {
      nodeId: raw.nodeId,
      meter: clamp(raw.meter),
      flags: flags,
      log: log,
      ending: ending
    };
  }

  function summary(state) {
    var node = NODES[state.nodeId];
    var lines = [];
    if (state.flags.honest) lines.push('You put a real date on the work.');
    if (state.flags.bridge) lines.push('You let them help write the customer note.');
    if (state.flags.seen) lines.push('At the offsite, you talked like a person.');
    if (state.flags.jabbed) lines.push('You opened with their outage. They kept the receipt.');
    if (state.flags.burned) lines.push('The bridge got a vendor excuse on top of a grudge.');
    if (state.flags.overpromise) lines.push('You promised the whole list. The sprint noticed.');
    if (node && node.epilogue) lines.push(node.epilogue);
    return lines;
  }

  function current(state) {
    return NODES[state.nodeId] || null;
  }

  return {
    STAGES: STAGES,
    NODES: NODES,
    FLAG_KEYS: FLAG_KEYS,
    clamp: clamp,
    stageFor: stageFor,
    startState: startState,
    advance: advance,
    choose: choose,
    play: play,
    pack: pack,
    unpack: unpack,
    summary: summary,
    current: current
  };
});
