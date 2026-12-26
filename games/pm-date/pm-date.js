/* Churn & Yearn — page. Story math lives in story.js. */
(function () {
  var Story = window.PmDateStory;
  var KEY = 'pmdate-v1';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var state = null;
  var mode = 'title';
  var shownWho = '';
  var revealing = false;
  var revealFull = '';
  var revealFrame = 0;
  var picking = false;

  var el = {
    stage: document.getElementById('stage'),
    chip: document.getElementById('scene-chip'),
    portrait: document.getElementById('portrait'),
    portraitWrap: document.getElementById('portrait-wrap'),
    portraitName: document.getElementById('portrait-name'),
    meter: document.getElementById('meter'),
    meterFill: document.getElementById('meter-fill'),
    meterNum: document.getElementById('meter-num'),
    stageLabel: document.getElementById('stage-label'),
    stageBlurb: document.getElementById('stage-blurb'),
    who: document.getElementById('who'),
    line: document.getElementById('line'),
    live: document.getElementById('line-live'),
    hint: document.getElementById('hint'),
    lap: document.getElementById('lap-keys'),
    choices: document.getElementById('choices'),
    title: document.getElementById('title-card'),
    name: document.getElementById('player-name'),
    cont: document.getElementById('continue'),
    restart: document.getElementById('restart')
  };

  function readSave() {
    try { return Story.restore(JSON.parse(localStorage.getItem(KEY) || 'null')); }
    catch (e) { return null; }
  }

  function writeSave() {
    if (!state) return;
    try { localStorage.setItem(KEY, JSON.stringify(Story.snapshot(state))); }
    catch (e) { /* a full disk still lets this meeting finish */ }
  }

  function clearSave() {
    try { localStorage.removeItem(KEY); } catch (e) {}
  }

  function cancelReveal() {
    if (revealFrame) cancelAnimationFrame(revealFrame);
    revealFrame = 0;
    revealing = false;
  }

  function coarsePointer() {
    return window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  }

  function setLapKeys() {
    if (!el.lap) return;
    if (mode === 'confirm') {
      el.lap.innerHTML = '<span><kbd>1</kbd> starts over</span><span><kbd>2</kbd> or <kbd>Esc</kbd> keeps going</span>';
      return;
    }
    if (state && state.phase === 'choice') {
      el.lap.innerHTML = '<span><kbd>1</kbd>–<kbd>3</kbd> pick a line</span><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> picks the focused line</span><span><kbd>Esc</kbd> restart</span>';
      return;
    }
    if (state && state.phase === 'done') {
      el.lap.innerHTML = '<span><kbd>Enter</kbd> or click plays again</span><span><kbd>Esc</kbd> restart</span>';
      return;
    }
    el.lap.innerHTML = '<span><kbd>Space</kbd> or click advances</span><span><kbd>1</kbd>–<kbd>3</kbd> pick a line</span><span><kbd>Enter</kbd> picks the first</span><span><kbd>Esc</kbd> restart</span>';
  }

  function setHint() {
    setLapKeys();
    if (mode === 'confirm') {
      el.hint.hidden = false;
      el.hint.textContent = coarsePointer() ? 'Tap Start over, or Keep going.' : '1 starts over. 2 keeps this meeting.';
      return;
    }
    if (!state || mode === 'title') {
      el.hint.hidden = true;
      return;
    }
    if (state.phase === 'choice') {
      el.hint.hidden = false;
      el.hint.textContent = coarsePointer() ? 'Tap a line.' : 'Press 1, 2, or 3. Arrows move. Enter picks the focused line.';
      return;
    }
    if (state.phase === 'done') {
      el.hint.hidden = false;
      el.hint.textContent = coarsePointer()
        ? 'That meeting is over. Tap Play again, or go back to the arcade.'
        : 'That meeting is over. Enter or click plays again, or go back to the arcade.';
      return;
    }
    el.hint.hidden = false;
    if (coarsePointer()) {
      el.hint.textContent = revealing ? 'Tap to skip the line.' : 'Tap to continue.';
      return;
    }
    el.hint.textContent = revealing ? 'Click or Space to skip the line.' : 'Space or click to continue.';
  }

  function reveal(text) {
    cancelReveal();
    revealFull = text || '';
    el.live.textContent = revealFull;
    if (reduce || !revealFull) {
      el.line.textContent = revealFull;
      setHint();
      return;
    }
    revealing = true;
    setHint();
    var i = 0;
    var last = 0;
    el.line.textContent = '';
    function tick(now) {
      if (!revealing) return;
      if (!last) last = now;
      var step = Math.max(1, Math.round((now - last) / 16));
      last = now;
      var next = revealFull.charAt(i);
      if (next === '.' || next === '?' || next === '!') step = Math.max(1, Math.floor(step / 2));
      i = Math.min(revealFull.length, i + step);
      el.line.textContent = revealFull.slice(0, i);
      if (i >= revealFull.length) {
        revealing = false;
        setHint();
        return;
      }
      revealFrame = requestAnimationFrame(tick);
    }
    revealFrame = requestAnimationFrame(tick);
  }

  function finishReveal() {
    if (!revealing) return false;
    cancelReveal();
    el.line.textContent = revealFull;
    setHint();
    return true;
  }

  function paintPortrait(who, mood) {
    var narration = !who || who === 'narration';
    el.portraitWrap.classList.toggle('is-dim', narration);
    if (!narration && shownWho !== who) {
      el.portrait.innerHTML = who === 'you' ? YOU_SVG : JORDAN_SVG;
      shownWho = who;
    }
    var svg = el.portrait.querySelector('svg');
    if (svg && !narration) svg.setAttribute('data-mood', mood || 'neutral');
    el.portraitName.textContent = narration ? '' : (who === 'you' ? state.playerName : 'Jordan Hale');
  }

  var lastMeter = null;

  function paintMeter() {
    var stage = Story.stageFor(state ? state.meter : Story.START_METER);
    var value = state ? state.meter : Story.START_METER;
    el.meter.dataset.stage = stage.id;
    el.meter.setAttribute('aria-valuenow', String(value));
    el.meter.setAttribute('aria-valuetext', stage.label + '. ' + stage.blurb);
    el.stageLabel.textContent = stage.label;
    el.stageBlurb.textContent = stage.blurb;
    el.meterFill.style.width = value + '%';
    el.meterFill.classList.toggle('is-empty', !(value > 0));
    if (el.meterNum) el.meterNum.textContent = String(value);
    if (lastMeter !== null && lastMeter !== value) {
      el.meter.classList.remove('is-tick');
      void el.meter.offsetWidth;
      el.meter.classList.add('is-tick');
    }
    lastMeter = value;
  }

  function button(label, key, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'choice';
    if (key) {
      var k = document.createElement('span');
      k.className = 'key';
      k.textContent = key;
      b.appendChild(k);
    }
    var t = document.createElement('span');
    t.textContent = label;
    b.appendChild(t);
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      b.classList.add('is-picked');
      onClick();
    });
    return b;
  }

  function showChoices() {
    el.choices.replaceChildren();
    if (mode === 'confirm') {
      el.choices.appendChild(button('Start over', '1', hardRestart));
      el.choices.appendChild(button('Keep going', '2', function () {
        mode = 'play';
        render();
        if (el.restart) el.restart.focus();
      }));
      return;
    }
    if (!state) return;
    if (state.phase === 'done') {
      el.choices.appendChild(button('Play again', '', function () { hardRestart(); }));
      var back = document.createElement('a');
      back.className = 'choice choice-link';
      back.href = '/';
      back.textContent = 'Back to the arcade';
      el.choices.appendChild(back);
      return;
    }
    Story.choices(state).forEach(function (choice) {
      el.choices.appendChild(button(choice.label, String(choice.index), function () {
        pick(choice.id);
      }));
    });
  }

  function render() {
    if (mode !== 'confirm') writeSave();
    paintMeter();
    if (!state) return;
    el.stage.dataset.scene = Story.sceneKey(state);
    var meet = Story.meetingLabel(state);
    var place = Story.placeLabel(state);
    el.chip.textContent = meet === place ? place : meet + ' · ' + place;
    var view = Story.present(state);
    if (mode === 'confirm') {
      el.who.textContent = '';
      cancelReveal();
      revealFull = 'Start over? This playthrough clears from this browser.';
      el.line.textContent = revealFull;
      el.live.textContent = revealFull;
      showChoices();
      setHint();
      var firstConfirm = el.choices.querySelector('button');
      if (firstConfirm) firstConfirm.focus();
      return;
    }
    if (state.phase === 'choice') {
      if (view) {
        el.who.textContent = view.who || '';
        paintPortrait(view.speaker, view.mood);
      }
      if (!el.line.textContent) {
        el.line.textContent = 'Jordan is waiting.';
        el.live.textContent = 'Jordan is waiting.';
      }
      showChoices();
      setHint();
      return;
    }
    el.choices.replaceChildren();
    if (!view) return;
    el.who.textContent = view.who || '';
    paintPortrait(view.speaker, view.mood);
    reveal(view.text);
    if (state.phase === 'done') showChoices();
  }

  function pick(id) {
    if (picking || !state || state.phase !== 'choice' || mode !== 'play') return;
    var next = Story.choose(state, id);
    if (next === state) return;
    picking = true;
    state = next;
    render();
    picking = false;
    if (el.line && mode === 'play') el.line.focus();
  }

  function choiceButtons() {
    return Array.prototype.slice.call(el.choices.querySelectorAll('button.choice, a.choice'));
  }

  function moveChoice(delta) {
    var buttons = choiceButtons();
    if (!buttons.length) return;
    var i = buttons.indexOf(document.activeElement);
    if (i < 0) i = delta > 0 ? -1 : 0;
    var next = buttons[(i + delta + buttons.length) % buttons.length];
    if (next) next.focus();
  }

  function onAdvance() {
    if (mode !== 'play' || !state) return;
    if (state.phase === 'done') {
      hardRestart();
      return;
    }
    if (finishReveal()) return;
    if (state.phase === 'choice') return;
    var next = Story.advance(state);
    if (next === state) return;
    state = next;
    render();
  }

  function showTitle() {
    mode = 'title';
    state = null;
    el.title.hidden = false;
    el.stage.dataset.scene = 'title';
    el.chip.textContent = 'Six meetings';
    el.choices.replaceChildren();
    el.who.textContent = '';
    el.line.textContent = '';
    el.live.textContent = '';
    paintMeter();
    setHint();
    var saved = readSave();
    el.cont.hidden = !saved;
    if (saved) el.name.value = saved.playerName;
    paintPortrait('jordan', 'skeptical');
    el.portraitWrap.classList.remove('is-dim');
    if (el.name) el.name.focus();
  }

  function begin(name) {
    state = Story.createGame(name);
    mode = 'play';
    el.title.hidden = true;
    render();
    if (el.line) el.line.focus();
  }

  function resume() {
    var saved = readSave();
    if (!saved) return begin(el.name.value);
    state = saved;
    mode = 'play';
    el.title.hidden = true;
    el.line.textContent = '';
    render();
    if (el.line) el.line.focus();
  }

  function hardRestart() {
    clearSave();
    showTitle();
    el.name.focus();
  }

  function askRestart() {
    if (mode === 'title' || !state || state.phase === 'done') {
      hardRestart();
      return;
    }
    mode = 'confirm';
    render();
  }

  el.title.addEventListener('submit', function (e) {
    e.preventDefault();
    begin(el.name.value);
  });
  el.cont.addEventListener('click', resume);
  el.restart.addEventListener('click', askRestart);
  el.line.addEventListener('click', onAdvance);
  el.stage.addEventListener('click', onAdvance);

  document.addEventListener('keydown', function (e) {
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var gameKey = e.key === ' ' || e.code === 'Space' || e.key === 'Enter' || e.key === 'Escape'
      || e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight'
      || e.key === 'c' || e.key === 'C' || /^[1-3]$/.test(e.key);
    if (e.repeat && gameKey) {
      e.preventDefault();
      return;
    }
    if (mode === 'title') {
      if ((e.key === 'c' || e.key === 'C') && el.cont && !el.cont.hidden) {
        e.preventDefault();
        resume();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (mode === 'confirm') {
        mode = 'play';
        render();
        if (el.restart) el.restart.focus();
        return;
      }
      askRestart();
      return;
    }
    var onControl = e.target && e.target.closest && e.target.closest('button, a');
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      if (mode === 'confirm' || (state && (state.phase === 'choice' || state.phase === 'done'))) {
        e.preventDefault();
        moveChoice((e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : -1);
      }
      return;
    }
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (mode === 'confirm') return;
      if (state && state.phase === 'choice') return;
      onAdvance();
      return;
    }
    if (e.key === 'Enter') {
      if (onControl || mode === 'confirm') return;
      if (state && state.phase === 'choice') {
        e.preventDefault();
        var focused = document.activeElement;
        var buttons = choiceButtons();
        var idx = buttons.indexOf(focused);
        if (idx >= 0) {
          focused.click();
          return;
        }
        var first = Story.choices(state)[0];
        if (first) pick(first.id);
        return;
      }
      e.preventDefault();
      onAdvance();
      return;
    }
    if (mode === 'confirm' && (e.key === '1' || e.key === '2')) {
      e.preventDefault();
      if (e.key === '1') hardRestart();
      else {
        mode = 'play';
        render();
        if (el.restart) el.restart.focus();
      }
      return;
    }
    if (state && state.phase === 'choice' && /^[1-3]$/.test(e.key)) {
      e.preventDefault();
      var list = Story.choices(state);
      var choice = list[Number(e.key) - 1];
      if (choice) pick(choice.id);
    }
  });

  if (window.matchMedia) {
    var media = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (media.addEventListener) {
      media.addEventListener('change', function () { reduce = media.matches; });
    }
  }

  var JORDAN_SVG = ''
    + '<svg viewBox="0 0 200 250" data-mood="neutral" aria-hidden="true">'
    + '<path d="M22 248c6-62 28-86 78-90 50 4 72 28 78 90" fill="#3c4d68"/>'
    + '<path d="M78 164h44l10 84H68z" fill="#f4efe6"/>'
    + '<path d="M96 164c8 16 4 40 4 84" fill="none" stroke="#c9bfb0" stroke-width="3"/>'
    + '<rect x="94" y="146" width="14" height="22" rx="5" fill="#e6bea0"/>'
    + '<ellipse cx="100" cy="104" rx="46" ry="52" fill="#f0c8ad"/>'
    + '<path d="M52 108c0-58 22-70 48-70s50 14 50 66c-8-34-24-46-50-46s-42 12-48 50z" fill="#2b2422"/>'
    + '<ellipse cx="146" cy="112" rx="7" ry="10" fill="#e4b89a"/>'
    + '<circle cx="152" cy="122" r="4.5" fill="none" stroke="#e3b341" stroke-width="2"/>'
    + '<ellipse cx="84" cy="108" rx="9" ry="7" fill="#fff"/>'
    + '<ellipse cx="118" cy="108" rx="9" ry="7" fill="#fff"/>'
    + '<circle cx="86" cy="109" r="3.2" fill="#241c1a"/>'
    + '<circle cx="120" cy="109" r="3.2" fill="#241c1a"/>'
    + '<path data-face="neutral soft" d="M68 90q16-12 24 0" fill="none" stroke="#4a342c" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="neutral soft" d="M110 90q14-12 24 0" fill="none" stroke="#4a342c" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="glare hurt" d="M70 96l22-10" fill="none" stroke="#4a342c" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="glare hurt" d="M132 86l-20 10" fill="none" stroke="#4a342c" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="skeptical surprised" d="M70 96q14-8 22-2" fill="none" stroke="#4a342c" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="skeptical" d="M112 84q16-14 22 2" fill="none" stroke="#4a342c" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="surprised" d="M112 80q16-8 24 4" fill="none" stroke="#4a342c" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="smile fond" d="M70 92q14-8 22 2" fill="none" stroke="#4a342c" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="smile fond" d="M110 92q14-8 24 2" fill="none" stroke="#4a342c" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="tired" d="M70 98h22M110 98h22" fill="none" stroke="#4a342c" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="neutral tired" d="M86 132h28" fill="none" stroke="#a86458" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="soft smile fond" d="M82 130q18 16 36 0" fill="none" stroke="#a86458" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="glare skeptical" d="M86 134q10 4 20-6" fill="none" stroke="#a86458" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="hurt" d="M84 138q16-12 32 0" fill="none" stroke="#a86458" stroke-width="3" stroke-linecap="round"/>'
    + '<ellipse data-face="surprised" cx="100" cy="136" rx="8" ry="7" fill="#a86458"/>'
    + '</svg>';

  var YOU_SVG = ''
    + '<svg viewBox="0 0 200 250" data-mood="neutral" aria-hidden="true">'
    + '<path d="M24 248c8-58 30-84 76-86 48 2 70 28 76 86" fill="#d7cbbd"/>'
    + '<path d="M86 170h28v78H86z" fill="#f7f3ea"/>'
    + '<path d="M78 168h44v16H78z" fill="#e3b341"/>'
    + '<rect x="96" y="188" width="10" height="18" rx="2" fill="#f7f3ea" stroke="#1a1408" stroke-width="1"/>'
    + '<rect x="93" y="146" width="16" height="24" rx="5" fill="#e2b494"/>'
    + '<ellipse cx="100" cy="104" rx="46" ry="52" fill="#e8c3a4"/>'
    + '<path d="M54 120c2-64 24-74 46-74s46 12 48 70c-14-28-28-40-48-40s-36 12-46 44z" fill="#7a4030"/>'
    + '<path d="M62 78c20-20 58-18 78 8" fill="none" stroke="#7a4030" stroke-width="10" stroke-linecap="round"/>'
    + '<ellipse cx="84" cy="108" rx="9" ry="7" fill="#fff"/>'
    + '<ellipse cx="118" cy="108" rx="9" ry="7" fill="#fff"/>'
    + '<circle cx="85" cy="109" r="3.2" fill="#2a211c"/>'
    + '<circle cx="119" cy="109" r="3.2" fill="#2a211c"/>'
    + '<path d="M62 108h30M110 108h30" fill="none" stroke="#2a3142" stroke-width="3"/>'
    + '<path d="M92 108v8M62 112c8 10 18 10 28 0M112 112c8 10 16 10 26 0" fill="none" stroke="#2a3142" stroke-width="3"/>'
    + '<path data-face="neutral soft tired" d="M70 92q14-8 22 0M110 92q14-8 22 0" fill="none" stroke="#5a3a30" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="glare hurt" d="M72 98l20-8M130 90l-20 8" fill="none" stroke="#5a3a30" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="skeptical surprised" d="M70 98q14-6 22 0" fill="none" stroke="#5a3a30" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="skeptical surprised" d="M110 84q16-12 24 2" fill="none" stroke="#5a3a30" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="smile fond" d="M70 94q14-10 22 0M110 94q14-10 22 0" fill="none" stroke="#5a3a30" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="neutral glare tired" d="M88 134h24" fill="none" stroke="#a56b5c" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="soft smile fond" d="M82 130q18 14 36 0" fill="none" stroke="#a56b5c" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="skeptical" d="M88 134q12 2 18-8" fill="none" stroke="#a56b5c" stroke-width="3" stroke-linecap="round"/>'
    + '<path data-face="hurt" d="M84 138q16-10 32 0" fill="none" stroke="#a56b5c" stroke-width="3" stroke-linecap="round"/>'
    + '<ellipse data-face="surprised" cx="100" cy="136" rx="7" ry="6" fill="#a56b5c"/>'
    + '</svg>';

  showTitle();
})();
