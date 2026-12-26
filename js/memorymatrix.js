/* ============================================
   MEMORY MATRIX — Simon on a 3×3 light grid.
   Watch the pattern, play it back. One more
   step every round, a little faster each time;
   three misses end the run.
   ============================================ */

const MemoryMatrixGame = (() => {
  const SIZE = 3;
  const CELL = 150;
  const GAP = 12;
  const PAD = 18;
  const WIDTH = PAD * 2 + SIZE * CELL + (SIZE - 1) * GAP;   // 510
  const HEIGHT = WIDTH;

  // Each pad owns a colour and a pentatonic pitch — the melody IS the
  // memory aid, exactly like the toy.
  const PADS = [
    { color: '#F778BA', freq: 262 }, { color: '#F7C948', freq: 294 }, { color: '#3FB950', freq: 330 },
    { color: '#22d3ee', freq: 392 }, { color: '#6C63FF', freq: 440 }, { color: '#F0883E', freq: 523 },
    { color: '#a78bfa', freq: 587 }, { color: '#58A6FF', freq: 659 }, { color: '#e06060', freq: 784 },
  ];

  let canvas, ctx;
  let seq, inputIdx, round, best;
  let lives;               // P6: 3 hearts — a miss replays the round instead of ending it
  let phase;               // 'idle' | 'showing' | 'input' | 'over'
  let litPad = -1;         // pad currently flashed (-1 none)
  let hover = -1;          // pad under the mouse, for the laptop ring
  let runToken = 0;        // invalidates stale playback timers (the ARC-5 lesson)
  let timeouts = [];
  let larkLevel = 'fair';
  const sfx = Utils.sfx;
  // Lark marks the opening steps of your turn, then stops. They never press.
  const LARK = {
    quiet: { id: 'quiet', steps: 1, rounds: 1 },
    fair: { id: 'fair', steps: 1, rounds: Infinity },
    sharp: { id: 'sharp', steps: 2, rounds: Infinity },
  };

  function init() {
    canvas = document.getElementById('mm-canvas');
    if (!canvas) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = WIDTH * dpr;
    canvas.height = HEIGHT * dpr;
    canvas.style.width = WIDTH + 'px';
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    best = Utils.highScore.load('matrix-best');
    larkLevel = loadLark();
    const larkSel = document.getElementById('mm-lark-level');
    if (larkSel) {
      larkSel.value = larkLevel;
      if (!larkSel.dataset.bound) {
        larkSel.dataset.bound = '1';
        larkSel.addEventListener('change', () => setLark(larkSel.value));
      }
    }
    phase = 'idle';
    seq = [];
    round = 0;
    lives = 3;
    updateInfo();
    paintNext();
    draw();

    document.addEventListener('keydown', Utils.whenViewActive('view-memorymatrix', handleKey));

    const overlayEl = document.getElementById('mm-overlay');
    if (overlayEl) overlayEl.addEventListener('click', () => { if (phase === 'over') start(); });

    canvas.addEventListener('click', e => {
      if (phase === 'idle' || phase === 'over') { start(); return; }
      const pad = padFromEvent(e);
      if (pad >= 0) pressPad(pad);
    });
    canvas.addEventListener('mousemove', e => {
      const pad = padFromEvent(e);
      if (pad === hover) return;
      hover = pad;
      draw();
    });
    canvas.addEventListener('mouseleave', () => {
      if (hover < 0) return;
      hover = -1;
      draw();
    });
  }

  function padFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return -1;
    // The board is 510px logical and shrinks or grows with CSS. CSS pixels
    // are not pad pixels — a tap in the middle used to miss every pad.
    const x = (e.clientX - r.left) * (WIDTH / r.width);
    const y = (e.clientY - r.top) * (HEIGHT / r.height);
    return padAt(x, y);
  }

  function padAt(x, y) {
    for (let i = 0; i < 9; i++) {
      const c = cellRect(i);
      if (x >= c.x && x <= c.x + CELL && y >= c.y && y <= c.y + CELL) return i;
    }
    return -1;
  }

  function cellRect(i) {
    const col = i % SIZE, row = Math.floor(i / SIZE);
    return { x: PAD + col * (CELL + GAP), y: PAD + row * (CELL + GAP) };
  }

  function clearTimers() {
    for (const t of timeouts) clearTimeout(t);
    timeouts = [];
  }
  function later(fn, ms) {
    const my = runToken;
    timeouts.push(setTimeout(() => { if (my === runToken) fn(); }, ms));
  }

  function start() {
    runToken++;
    clearTimers();
    seq = [];
    round = 0;
    lives = 3;
    phase = 'idle';
    sfx('start');
    const overlay = document.getElementById('mm-overlay');
    if (overlay) overlay.style.display = 'none';
    nextRound();
    paintNext();
  }

  function nextRound() {
    round++;
    seq.push(Math.floor(Math.random() * 9));
    inputIdx = 0;
    updateInfo();
    playback();
  }

  // Flash the sequence. Playback tightens as rounds climb so late rounds
  // test memory at speed, not patience.
  function flashFor(roundN) {
    return { on: Math.max(160, 420 - roundN * 18), gap: Math.max(70, 150 - roundN * 5) };
  }

  // hit advances one step, round clears the pattern, miss spends a heart,
  // over ends the run.
  function larkPad(sequence, step, roundN, levelId) {
    const level = LARK[levelId] || LARK.fair;
    if (!sequence || step < 0 || step >= level.steps || step >= sequence.length) return -1;
    if (roundN > level.rounds) return -1;
    return sequence[step];
  }

  function larkNote(pad) {
    if (pad < 0) return 'Lark is listening.';
    return 'Lark: this one.';
  }

  function currentLark() {
    if (phase !== 'input') return -1;
    return larkPad(seq, inputIdx, round, larkLevel);
  }

  function paintLark() {
    const el = document.getElementById('mm-lark');
    if (!el) return;
    el.textContent = larkNote(currentLark());
  }

  function loadLark() {
    try {
      const saved = localStorage.getItem('matrix-lark');
      if (saved === 'quiet' || saved === 'fair' || saved === 'sharp') return saved;
    } catch (e) { /* private mode */ }
    return 'fair';
  }

  function setLark(levelId) {
    if (!LARK[levelId]) return;
    larkLevel = levelId;
    try { localStorage.setItem('matrix-lark', levelId); } catch (e) { /* private mode */ }
    const sel = document.getElementById('mm-lark-level');
    if (sel && sel.value !== levelId) sel.value = levelId;
    paintLark();
    if (ctx) draw();
  }

  function gradePress(pad, expected, step, length, hearts) {
    if (pad === expected) {
      const next = step + 1;
      return next >= length ? { result: 'round' } : { result: 'hit', step: next };
    }
    if (hearts > 1) return { result: 'miss', lives: hearts - 1 };
    return { result: 'over' };
  }

  function playback() {
    phase = 'showing';
    const timing = flashFor(round);
    const on = timing.on;
    const gap = timing.gap;
    let t = 450;
    seq.forEach((pad, i) => {
      later(() => { litPad = pad; SFX.note(PADS[pad].freq, on / 1000 + 0.05); draw(); }, t);
      later(() => { litPad = -1; draw(); }, t + on);
      t += on + gap;
    });
    later(() => { phase = 'input'; paintLark(); paintNext(); draw(); }, t + 60);
    paintNext();
    draw();
  }

  function pressPad(pad) {
    if (phase !== 'input') return;
    litPad = pad;
    draw();
    later(() => { litPad = -1; draw(); }, 170);

    const grade = gradePress(pad, seq[inputIdx], inputIdx, seq.length, lives);
    if (grade.result === 'hit' || grade.result === 'round') {
      SFX.note(PADS[pad].freq, 0.18);
      if (grade.result === 'round') {
        phase = 'showing';           // lock input during the inter-round beat
        paintNext();
        later(() => nextRound(), 650);
      } else {
        inputIdx = grade.step;
        paintLark();
        paintNext();
      }
    } else if (grade.result === 'miss') {
      // Miss with hearts to spare: burn one, replay the SAME pattern.
      lives = grade.lives;
      phase = 'showing';        // lock input during the red flash + replay
      sfx('die');
      Effects.shakeCanvas(canvas, 6, 220);
      inputIdx = 0;
      updateInfo();
      paintNext();
      draw(pad);
      later(() => playback(), 900);
    } else {
      lives = 0;
      endGame(pad);
    }
  }

  function handleKey(e) {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); start(); return; }
    if ((phase === 'idle' || phase === 'over') &&
        [' ', 'Enter', '1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(e.key)) {
      e.preventDefault(); start(); return;
    }
    // Pads map to 1-9 in reading order: 1-2-3 across the top row.
    if (phase === 'input' && /^[1-9]$/.test(e.key)) {
      e.preventDefault();
      pressPad(+e.key - 1);
    }
  }

  function endGame(wrongPad) {
    phase = 'over';
    runToken++;             // kill any queued flashes
    clearTimers();
    litPad = -1;
    sfx('over');
    Effects.shakeCanvas(canvas, 8, 300);
    const completed = round - 1;
    best = Utils.highScore.save('matrix-best', completed, best);
    updateInfo();
    draw(wrongPad);
    Utils.showGameOver('mm-overlay', {
      lines: [`Rounds: ${completed} &nbsp;·&nbsp; Best: ${best}`,
              `The pattern was ${seq.length} steps`],
      hint: 'Click, Space, or tap to try again',
    });
    paintNext();
  }

  function updateInfo() {
    const roundEl = document.getElementById('mm-round');
    const bestEl = document.getElementById('mm-best');
    const lenEl = document.getElementById('mm-len');
    if (roundEl) roundEl.textContent = Math.max(1, round);
    if (bestEl) bestEl.textContent = best;
    if (lenEl) lenEl.textContent = seq ? seq.length : 0;
    const livesEl = document.getElementById('mm-lives');
    if (livesEl) livesEl.textContent = '♥'.repeat(Math.max(0, lives ?? 3)) || '—';
    paintLark();
    paintNext();
  }

  function paintCta() {
    const startBtn = document.querySelector('#view-memorymatrix .game-controls button[data-key="R"]');
    const idle = phase === 'idle' || phase === 'over';
    if (startBtn) startBtn.classList.toggle('primary', idle);
  }

  function paintNext() {
    const next = document.getElementById('mm-next');
    paintCta();
    if (!next) return;
    if (phase === 'over') next.textContent = 'Click or R to try again';
    else if (phase === 'showing') next.textContent = 'Watch the pattern';
    else if (phase === 'input') next.textContent = 'Repeat the pattern';
    else next.textContent = 'Click the grid to start';
  }

  function draw(wrongPad) {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    for (let i = 0; i < 9; i++) {
      const c = cellRect(i);
      const lit = i === litPad;
      const wrong = wrongPad === i;
      ctx.fillStyle = wrong ? '#F85149' : PADS[i].color;
      ctx.globalAlpha = lit || wrong ? 1 : 0.22;
      if (lit || wrong) { ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 26; }
      const r = 14;
      ctx.beginPath();
      ctx.moveTo(c.x + r, c.y);
      ctx.arcTo(c.x + CELL, c.y, c.x + CELL, c.y + CELL, r);
      ctx.arcTo(c.x + CELL, c.y + CELL, c.x, c.y + CELL, r);
      ctx.arcTo(c.x, c.y + CELL, c.x, c.y, r);
      ctx.arcTo(c.x, c.y, c.x + CELL, c.y, r);
      ctx.fill();
      ctx.shadowBlur = 0;
      if (i === hover && !lit && !wrong) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#f0f6fc';
        ctx.lineWidth = 3;
        ctx.strokeRect(c.x + 4, c.y + 4, CELL - 8, CELL - 8);
      }
      // Key hint in the corner of each pad
      ctx.globalAlpha = lit ? 0.9 : 0.35;
      ctx.fillStyle = '#0d1117';
      ctx.font = 'bold 13px Inter, sans-serif';
      ctx.fillText(String(i + 1), c.x + 10, c.y + 22);
    }
    ctx.globalAlpha = 1;

    const cue = currentLark();
    if (cue >= 0) {
      const c = cellRect(cue);
      ctx.strokeStyle = '#7ee0ff';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#7ee0ff';
      ctx.shadowBlur = 12;
      ctx.strokeRect(c.x + 6, c.y + 6, CELL - 12, CELL - 12);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#7ee0ff';
      ctx.font = '700 13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Lark', c.x + CELL / 2, c.y + 36);
      ctx.textAlign = 'left';
    }

    if (phase === 'showing') {
      ctx.fillStyle = '#7D8590';
      ctx.font = '13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WATCH…', WIDTH / 2, HEIGHT - 4);
      ctx.textAlign = 'left';
    } else if (phase === 'input') {
      ctx.fillStyle = '#3FB950';
      ctx.font = '13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('YOUR TURN', WIDTH / 2, HEIGHT - 4);
      ctx.textAlign = 'left';
    }

    if (phase === 'idle') {
      ctx.fillStyle = 'rgba(13, 17, 23, 0.7)';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = '#E6EDF3';
      ctx.font = '20px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Click, Space, or tap to start', WIDTH / 2, HEIGHT / 2);
      ctx.font = '12px Inter, sans-serif';
      ctx.fillStyle = '#d5deea';
      ctx.fillText('Watch the pattern, repeat it — keys 1-9 or tap the pads', WIDTH / 2, HEIGHT / 2 + 24);
      ctx.textAlign = 'left';
    }
  }

  function destroy() {
    runToken++;
    clearTimers();
    phase = 'idle';
    seq = [];
    round = 0;
    litPad = -1;
    const ov = document.getElementById('mm-overlay'); if (ov) ov.style.display = 'none';
    lives = 3;
    updateInfo();
    paintNext();
    draw();
  }

  return {
    init, start, destroy, hitPad: padAt, setLark,
    rules: { flashFor, gradePress, larkPad, larkNote, lark: LARK },
  };
})();
