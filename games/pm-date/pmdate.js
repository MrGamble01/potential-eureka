/* Take This Offline — page. Story math lives in story.js. */
(function () {
  var SAVE_KEY = 'pmdate-v1';
  var state = null;
  var shownMeter = null;
  var shownStage = null;
  var typing = null;
  var hot = 0;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  var room = document.getElementById('room');
  var face = document.getElementById('face');
  var place = document.getElementById('place');
  var panelTitle = document.getElementById('panel-title');
  var panelPlay = document.getElementById('panel-play');
  var continueBtn = document.getElementById('continue');
  var beginBtn = document.getElementById('begin');
  var restartBtn = document.getElementById('restart');
  var meter = document.getElementById('meter');
  var stageLabel = document.getElementById('stage-label');
  var meterNum = document.getElementById('meter-num');
  var meterFill = document.getElementById('meter-fill');
  var delta = document.getElementById('delta');
  var toast = document.getElementById('toast');
  var who = document.getElementById('who');
  var line = document.getElementById('line');
  var lineSr = document.getElementById('line-sr');
  var choices = document.getElementById('choices');
  var endingActions = document.getElementById('ending-actions');
  var epilogue = document.getElementById('epilogue');
  var hint = document.getElementById('hint');
  var againBtn = document.getElementById('again');
  var confirmEl = document.getElementById('confirm');
  var confirmYes = document.getElementById('confirm-yes');
  var confirmNo = document.getElementById('confirm-no');

  function readSave() {
    try {
      return PmDate.unpack(JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'));
    } catch (e) {
      return null;
    }
  }

  function writeSave(next) {
    try {
      if (!next) localStorage.removeItem(SAVE_KEY);
      else localStorage.setItem(SAVE_KEY, JSON.stringify(PmDate.pack(next)));
    } catch (e) { /* private mode still plays */ }
  }

  function motionOff() {
    return !!(reduce && reduce.matches);
  }

  function showTitle() {
    state = null;
    stopType();
    var saved = readSave();
    room.dataset.room = 'title';
    face.dataset.mood = 'cold';
    place.textContent = 'A PM dating sim';
    panelTitle.hidden = false;
    panelPlay.hidden = true;
    restartBtn.hidden = true;
    continueBtn.hidden = !saved;
    beginBtn.textContent = saved ? 'Start over' : 'Begin';
  }

  function startFresh() {
    closeConfirm();
    writeSave(null);
    state = PmDate.startState();
    shownMeter = null;
    shownStage = null;
    enterPlay();
  }

  function resume() {
    var saved = readSave();
    if (!saved) return startFresh();
    state = saved;
    shownMeter = null;
    shownStage = null;
    enterPlay();
  }

  function enterPlay() {
    panelTitle.hidden = true;
    panelPlay.hidden = false;
    restartBtn.hidden = false;
    writeSave(state);
    render();
  }

  function stopType() {
    if (typing) cancelAnimationFrame(typing);
    typing = null;
  }

  function paintMeter(value, silent) {
    var stage = PmDate.stageFor(value);
    meter.dataset.stage = stage.id;
    meter.setAttribute('aria-valuenow', String(value));
    meter.setAttribute('aria-valuetext', stage.label + ', ' + value);
    stageLabel.textContent = stage.label;
    meterNum.textContent = String(value);
    meterFill.style.width = value + '%';
    if (!silent && shownMeter != null && shownMeter !== value) {
      var diff = value - shownMeter;
      delta.textContent = (diff > 0 ? '+' : '') + diff;
      delta.hidden = false;
    } else {
      delta.hidden = true;
    }
    if (!silent && shownStage && shownStage !== stage.id) {
      toast.hidden = false;
      toast.textContent = stage.label;
    } else {
      toast.hidden = true;
    }
    shownMeter = value;
    shownStage = stage.id;
  }

  function reveal(text, done) {
    stopType();
    line.textContent = '';
    lineSr.textContent = '';
    line.dataset.done = '0';
    choices.innerHTML = '';
    endingActions.hidden = true;
    if (motionOff()) {
      line.textContent = text;
      finishReveal(text, done);
      return;
    }
    var i = 0;
    var last = 0;
    function step(now) {
      var wait = /[.!?]/.test(text.charAt(i - 1)) ? 42 : 16;
      if (now - last >= wait) {
        i += 1;
        line.textContent = text.slice(0, i);
        last = now;
      }
      if (i < text.length) typing = requestAnimationFrame(step);
      else finishReveal(text, done);
    }
    typing = requestAnimationFrame(step);
  }

  function finishReveal(text, done) {
    typing = null;
    line.dataset.done = '1';
    var node = PmDate.current(state);
    var speaker = node && node.speaker ? node.speaker + '. ' : '';
    lineSr.textContent = speaker + text;
    if (done) done();
  }

  function skipReveal() {
    var node = PmDate.current(state);
    if (!node || line.dataset.done === '1') return false;
    stopType();
    line.textContent = node.text;
    finishReveal(node.text, function () { showRest(node); });
    return true;
  }

  function showRest(node) {
    if (node.choices) showChoices(node.choices);
    else choices.innerHTML = '';
    if (node.ending) showEnding(node);
    else endingActions.hidden = true;
    hint.textContent = node.ending
      ? 'Enter to play again'
      : (node.choices ? 'Press 1–' + node.choices.length + ' or Enter' : 'Space to continue');
  }

  function showChoices(list) {
    hot = 0;
    choices.innerHTML = '';
    list.forEach(function (choice, index) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'choice' + (index === 0 ? ' is-hot' : '');
      button.dataset.id = choice.id;
      var key = document.createElement('kbd');
      key.textContent = String(index + 1);
      var span = document.createElement('span');
      span.textContent = choice.label;
      button.appendChild(key);
      button.appendChild(span);
      button.addEventListener('mouseenter', function () { setHot(index); });
      button.addEventListener('click', function () { pick(choice.id); });
      choices.appendChild(button);
    });
  }

  function setHot(index) {
    var buttons = choices.querySelectorAll('.choice');
    if (!buttons.length) return;
    hot = (index + buttons.length) % buttons.length;
    buttons.forEach(function (button, i) { button.classList.toggle('is-hot', i === hot); });
  }

  function showEnding(node) {
    endingActions.hidden = false;
    epilogue.innerHTML = '';
    PmDate.summary(state).forEach(function (item) {
      var li = document.createElement('li');
      li.textContent = item;
      epilogue.appendChild(li);
    });
    var names = { lovers: 'Lovers', churn: 'Churned', almost: 'Almost', colleagues: 'Renewed' };
    place.textContent = (names[node.ending] || 'Ended') + ' · ' + node.place;
  }

  function render() {
    var node = PmDate.current(state);
    room.dataset.room = node.room;
    face.dataset.mood = node.mood;
    who.textContent = node.speaker || 'Narration';
    who.classList.toggle('narration', !node.speaker);
    line.classList.toggle('narration', !node.speaker);
    place.textContent = node.scene + ' · ' + node.place;
    paintMeter(state.meter, shownMeter == null);
    reveal(node.text, function () { showRest(node); });
    writeSave(state);
  }

  function go(next) {
    state = next;
    render();
  }

  function pick(id) {
    if (!state || confirmEl.hidden === false) return;
    var node = PmDate.current(state);
    if (!node || !node.choices || line.dataset.done !== '1') return;
    go(PmDate.choose(state, id));
  }

  function continueStory() {
    if (!state || line.dataset.done !== '1') return;
    var node = PmDate.current(state);
    if (!node || node.choices || node.ending) return;
    go(PmDate.advance(state));
  }

  function openConfirm() {
    confirmEl.hidden = false;
    confirmYes.focus();
  }

  function closeConfirm() {
    confirmEl.hidden = true;
  }

  function onKey(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (!confirmEl.hidden) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeConfirm();
      }
      return;
    }
    if (!state) return;
    if (event.key === ' ' || event.code === 'Space') {
      event.preventDefault();
      if (!skipReveal()) continueStory();
      return;
    }
    if (event.key === 'Escape') return;
    var node = PmDate.current(state);
    if (!node) return;
    if (node.ending && line.dataset.done === '1' && (event.key === 'Enter' || event.key === 'r' || event.key === 'R')) {
      event.preventDefault();
      startFresh();
      return;
    }
    if (!node.choices) {
      if (event.key === 'Enter') {
        event.preventDefault();
        if (!skipReveal()) continueStory();
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (line.dataset.done !== '1') skipReveal();
      else {
        var buttons = choices.querySelectorAll('.choice');
        if (buttons[hot]) pick(buttons[hot].dataset.id);
      }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault();
      setHot(hot + 1);
      return;
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault();
      setHot(hot - 1);
      return;
    }
    if (/^[1-3]$/.test(event.key)) {
      var index = Number(event.key) - 1;
      var choice = node.choices[index];
      if (!choice) return;
      event.preventDefault();
      if (line.dataset.done !== '1') {
        stopType();
        line.textContent = node.text;
        finishReveal(node.text, function () { showRest(node); pick(choice.id); });
      } else pick(choice.id);
    }
  }

  beginBtn.addEventListener('click', function () {
    if (readSave()) openConfirm();
    else startFresh();
  });
  continueBtn.addEventListener('click', resume);
  restartBtn.addEventListener('click', openConfirm);
  againBtn.addEventListener('click', startFresh);
  confirmYes.addEventListener('click', startFresh);
  confirmNo.addEventListener('click', function () {
    closeConfirm();
    if (state) line.focus && restartBtn.focus();
  });
  document.addEventListener('keydown', onKey);
  panelPlay.addEventListener('click', function (event) {
    if (event.target.closest('button')) return;
    if (!skipReveal()) continueStory();
  });
  if (reduce && reduce.addEventListener) {
    reduce.addEventListener('change', function () {
      if (motionOff() && state && line.dataset.done !== '1') skipReveal();
    });
  }

  showTitle();
})();
