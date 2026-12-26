/* ============================================
   MINEFIELD — a modern Minesweeper
   First-click-safe, chording, 3 difficulties,
   per-difficulty best times, mobile long-press.
   ============================================ */

const MinesweeperGame = (() => {
  const DIFFS = {
    beginner:     { cols: 9,  rows: 9,  mines: 10, cell: 32, label: 'Beginner' },
    intermediate: { cols: 16, rows: 16, mines: 40, cell: 26, label: 'Intermediate' },
    expert:       { cols: 30, rows: 16, mines: 99, cell: 22, label: 'Expert' },
  };
  const NUM_COLORS = [null, '#58A6FF', '#3FB950', '#F85149', '#BC8CFF', '#F0883E', '#22d3ee', '#E6EDF3', '#8B949E'];

  let canvas, ctx;
  let diff = 'beginner';
  let cols, rows, mineCount, CELL;
  let cells;              // flat array of { mine, revealed, flagged, count, pop }
  let state;             // 'ready' | 'playing' | 'won' | 'lost'
  let placed;            // mines placed yet (first-click-safe)
  let flags, revealedCount, elapsed, flagMode = false;
  let aim = null;
  let shake = 0, flash = 0, confetti = [];
  let rafId = null;
  let lastFace = '🙂';
  let dotLevel = 'fair';
  let dotSeen = 0;
  let dotMark = null;
  // Dot rings one square the numbers already prove is safe, then waits.
  // They never click, flag, or guess.
  const DOT = {
    quiet: { id: 'quiet', wait: 8 },
    fair: { id: 'fair', wait: 4 },
    sharp: { id: 'sharp', wait: 2 },
  };

  const sfx = Utils.sfx;
  const viewActive = () => {
    const v = document.getElementById('view-minesweeper');
    return v && v.classList.contains('active');
  };
  const idx = (r, c) => r * cols + c;

  function init() {
    canvas = document.getElementById('mines-canvas');
    if (!canvas) return;
    diff = localStorage.getItem('mines-diff') || 'beginner';
    dotLevel = loadDot();
    const dotSel = document.getElementById('mines-dot-level');
    if (dotSel) {
      dotSel.value = dotLevel;
      if (!dotSel.dataset.bound) {
        dotSel.dataset.bound = '1';
        dotSel.addEventListener('change', () => setDot(dotSel.value));
      }
    }
    if (!DIFFS[diff]) diff = 'beginner';
    setupCanvas();
    newGame();

    canvas.addEventListener('mousedown', onMouse);
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('mousemove', e => { aim = cellAt(e.clientX, e.clientY); });
    canvas.addEventListener('mouseleave', () => { aim = null; });
    document.addEventListener('keydown', Utils.whenViewActive('view-minesweeper', onKey));
    bindTouch();

    startLoop();
    syncControls();
  }

  function cellPx() {
    const w = typeof window !== 'undefined' ? window.innerWidth : 0;
    const h = typeof window !== 'undefined' ? window.innerHeight : 0;
    const d = DIFFS[diff];
    if (w >= 1100 && h >= 700) {
      if (diff === 'beginner') return 52;
      if (diff === 'intermediate') return 32;
      return 30;
    }
    if (w >= 768 && h >= 900) {
      if (diff === 'beginner') return 42;
      if (diff === 'intermediate') return 28;
      return 22;
    }
    return d.cell;
  }

  function setupCanvas() {
    const d = DIFFS[diff];
    cols = d.cols; rows = d.rows; mineCount = d.mines; CELL = cellPx();
    const w = cols * CELL, h = rows * CELL;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Daily-challenge plumbing (SITE-3 extension): the mine shuffle draws
  // from the seeded stream on daily runs. First-click safety still moves
  // mines out of your opening — the shared seed shares the SEQUENCE, so
  // identical first clicks get identical boards.
  let dailyRun = false;
  function drand() { return (typeof Daily !== 'undefined') ? Daily.rand('minesweeper') : Math.random(); }

  function newGame() {
    dailyRun = (typeof Daily !== 'undefined') && Daily.begin('minesweeper');
    cells = Array.from({ length: cols * rows }, () => ({ mine: false, revealed: false, flagged: false, count: 0, pop: 0 }));
    state = 'ready';
    placed = false;
    flags = 0; revealedCount = 0; elapsed = 0;
    dotSeen = 0; dotMark = null;
    shake = 0; flash = 0; confetti = [];
    lastFace = '🙂';
    setStatus('');
    updateHud();
    paintDot();
  }

  function setDifficulty(d) {
    if (!DIFFS[d]) return;
    diff = d;
    localStorage.setItem('mines-diff', d);
    setupCanvas();
    newGame();
    syncControls();
  }

  function toggleFlagMode() {
    flagMode = !flagMode;
    const btn = document.getElementById('mines-flag-btn');
    if (btn) {
      btn.textContent = flagMode ? '🚩 Flag mode: ON' : '🚩 Flag mode: OFF';
      btn.classList.toggle('active', flagMode);
      btn.classList.remove('primary');
    }
  }

  // ---- mine placement (first-click-safe) ----
  function safeZone(boardCols, boardRows, safeR, safeC) {
    const safe = new Set();
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const nr = safeR + dr, nc = safeC + dc;
        if (nr >= 0 && nr < boardRows && nc >= 0 && nc < boardCols) safe.add(nr * boardCols + nc);
      }
    return safe;
  }

  function minesAround(boardCols, boardRows, isMine, r, c) {
    let n = 0;
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < boardRows && nc >= 0 && nc < boardCols && isMine(nr, nc)) n++;
      }
    return n;
  }

  function chordOpens(count, flagged) {
    return count > 0 && flagged === count;
  }

  function cellNeighbors(boardCols, boardRows, r, c) {
    const out = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < boardRows && nc >= 0 && nc < boardCols) out.push([nr, nc]);
      }
    }
    return out;
  }

  // Squares the open numbers already prove are safe. Mine bits are ignored.
  function dotSafes(list, boardCols, boardRows) {
    const safe = new Set();
    const groups = [];
    for (let r = 0; r < boardRows; r++) {
      for (let c = 0; c < boardCols; c++) {
        const cell = list[r * boardCols + c];
        if (!cell || !cell.revealed || !cell.count) continue;
        const hidden = [];
        let flagged = 0;
        const around = cellNeighbors(boardCols, boardRows, r, c);
        for (let i = 0; i < around.length; i++) {
          const nr = around[i][0], nc = around[i][1];
          const neighbor = list[nr * boardCols + nc];
          if (!neighbor || neighbor.revealed) continue;
          if (neighbor.flagged) flagged++;
          else hidden.push(nr + ',' + nc);
        }
        if (flagged === cell.count) {
          for (let i = 0; i < hidden.length; i++) safe.add(hidden[i]);
        }
        const left = cell.count - flagged;
        if (left >= 0 && hidden.length) groups.push({ left, hidden });
      }
    }
    for (let i = 0; i < groups.length; i++) {
      for (let j = 0; j < groups.length; j++) {
        if (i === j || groups[i].left !== groups[j].left) continue;
        const bigger = groups[i].hidden;
        const smaller = groups[j].hidden;
        if (bigger.length <= smaller.length) continue;
        let contains = true;
        for (let k = 0; k < smaller.length; k++) {
          if (bigger.indexOf(smaller[k]) < 0) { contains = false; break; }
        }
        if (!contains) continue;
        for (let k = 0; k < bigger.length; k++) {
          if (smaller.indexOf(bigger[k]) < 0) safe.add(bigger[k]);
        }
      }
    }
    const out = [];
    for (const key of safe) {
      const parts = key.split(',');
      const r = +parts[0], c = +parts[1];
      const cell = list[r * boardCols + c];
      if (!cell || cell.revealed || cell.flagged) continue;
      out.push({ r, c });
    }
    out.sort((a, b) => a.r - b.r || a.c - b.c);
    return out;
  }

  function dotHint(list, boardCols, boardRows) {
    const safes = dotSafes(list, boardCols, boardRows);
    return safes.length ? { r: safes[0].r, c: safes[0].c } : null;
  }

  function dotNote(hint, ready) {
    if (!ready) return 'Dot is listening.';
    if (!hint) return 'Dot sees no sure square.';
    return 'Dot: this square is safe.';
  }

  function dotReady() {
    return revealedCount - dotSeen >= (DOT[dotLevel] || DOT.fair).wait;
  }

  function refreshDot() {
    if (state !== 'playing') { dotMark = null; paintDot(); return; }
    if (dotMark) {
      const cell = cells[idx(dotMark.r, dotMark.c)];
      const still = dotSafes(cells, cols, rows).some(s => s.r === dotMark.r && s.c === dotMark.c);
      if (!cell || cell.revealed || cell.flagged || !still) {
        dotMark = null;
        dotSeen = revealedCount;
      }
    }
    if (!dotMark && dotReady()) {
      const hint = dotHint(cells, cols, rows);
      if (hint) dotMark = hint;
    }
    paintDot();
  }

  function paintDot() {
    const el = document.getElementById('mines-dot');
    if (!el) return;
    el.textContent = dotNote(dotMark, dotReady() || !!dotMark);
  }

  function loadDot() {
    try {
      const saved = localStorage.getItem('mines-dot');
      if (saved === 'quiet' || saved === 'fair' || saved === 'sharp') return saved;
    } catch (e) { /* private mode */ }
    return 'fair';
  }

  function setDot(levelId) {
    if (!DOT[levelId]) return;
    dotLevel = levelId;
    try { localStorage.setItem('mines-dot', levelId); } catch (e) { /* private mode */ }
    const sel = document.getElementById('mines-dot-level');
    if (sel && sel.value !== levelId) sel.value = levelId;
    refreshDot();
  }

  function hiddenSafe(list) {
    let hidden = 0;
    for (const cell of list) if (!cell.mine && !cell.revealed) hidden++;
    return hidden;
  }

  function placeMines(safeR, safeC) {
    // Exclude the first-clicked cell AND its neighbours, so the first reveal
    // always opens a cascade rather than a lone number.
    const safe = safeZone(cols, rows, safeR, safeC);
    const pool = [];
    for (let i = 0; i < cols * rows; i++) if (!safe.has(i)) pool.push(i);
    // Fisher–Yates partial shuffle for the mine positions.
    for (let i = 0; i < mineCount && pool.length; i++) {
      const j = i + Math.floor(drand() * (pool.length - i));
      [pool[i], pool[j]] = [pool[j], pool[i]];
      cells[pool[i]].mine = true;
    }
    // Precompute neighbour counts.
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        if (cells[idx(r, c)].mine) continue;
        cells[idx(r, c)].count = minesAround(cols, rows, (nr, nc) => cells[idx(nr, nc)].mine, r, c);
      }
    placed = true;
  }

  function forNeighbors(r, c, fn) {
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) fn(nr, nc);
      }
  }

  // ---- input ----
  function cellAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const sx = (cols * CELL) / rect.width, sy = (rows * CELL) / rect.height;
    const c = Math.floor((clientX - rect.left) * sx / CELL);
    const r = Math.floor((clientY - rect.top) * sy / CELL);
    if (r < 0 || r >= rows || c < 0 || c >= cols) return null;
    return { r, c };
  }

  function sameCell(a, b) {
    return !!(a && b && a.r === b.r && a.c === b.c);
  }

  function onKey(e) {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === 'r' || e.key === 'R') { newGame(); e.preventDefault(); return; }
    if (e.key === '1') { setDifficulty('beginner'); e.preventDefault(); return; }
    if (e.key === '2') { setDifficulty('intermediate'); e.preventDefault(); return; }
    if (e.key === '3') { setDifficulty('expert'); e.preventDefault(); return; }
    if (state === 'won' || state === 'lost') return;
    if (!aim) aim = { r: 0, c: 0 };
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') aim = { r: Math.max(0, aim.r - 1), c: aim.c };
    else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') aim = { r: Math.min(rows - 1, aim.r + 1), c: aim.c };
    else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') aim = { r: aim.r, c: Math.max(0, aim.c - 1) };
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') aim = { r: aim.r, c: Math.min(cols - 1, aim.c + 1) };
    else if (e.key === ' ' || e.key === 'Enter') primary(aim.r, aim.c);
    else if (e.key === 'f' || e.key === 'F') flag(aim.r, aim.c);
    else return;
    e.preventDefault();
  }

  function onMouse(e) {
    // The board says a click starts the next field. It used to swallow
    // that click, so the only way back in was the New Game button.
    if (state === 'won' || state === 'lost') { newGame(); e.preventDefault(); return; }
    const at = cellAt(e.clientX, e.clientY);
    if (!at) return;
    const right = e.button === 2 || (flagMode && e.button === 0);
    if (right) flag(at.r, at.c);
    else primary(at.r, at.c);
    e.preventDefault();
  }

  function bindTouch() {
    let pressTimer = null, longFired = false, startAt = null;
    canvas.addEventListener('touchstart', e => {
      if (state === 'won' || state === 'lost') { newGame(); e.preventDefault(); return; }
      const t = e.touches[0];
      startAt = cellAt(t.clientX, t.clientY);
      longFired = false;
      pressTimer = setTimeout(() => {
        longFired = true;
        if (startAt) { flag(startAt.r, startAt.c); if (navigator.vibrate) navigator.vibrate(15); }
      }, 380);
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchend', e => {
      clearTimeout(pressTimer);
      if (longFired || !startAt) return;
      if (flagMode) flag(startAt.r, startAt.c);
      else primary(startAt.r, startAt.c);
      e.preventDefault();
    }, { passive: false });
    // A resting finger jitters a pixel or two. That is still the same cell —
    // cancelling on any move meant the long-press flag almost never fired.
    canvas.addEventListener('touchmove', e => {
      const t = e.touches && e.touches[0];
      if (!t || !sameCell(startAt, cellAt(t.clientX, t.clientY))) clearTimeout(pressTimer);
    });
  }

  // Primary action: reveal, or chord on an already-revealed number.
  function primary(r, c) {
    const cell = cells[idx(r, c)];
    if (cell.flagged) return;
    if (cell.revealed) { chord(r, c); return; }
    if (!placed) { placeMines(r, c); state = 'playing'; }
    reveal(r, c);
    checkWin();
    refreshDot();
    updateHud();
  }

  function reveal(r, c) {
    const cell = cells[idx(r, c)];
    if (cell.revealed || cell.flagged) return;
    cell.revealed = true;
    cell.pop = 1;
    revealedCount++;
    if (cell.mine) { lose(r, c); return; }
    sfx('move');
    if (cell.count === 0) {
      // Flood-fill the connected empty region.
      forNeighbors(r, c, (nr, nc) => {
        if (!cells[idx(nr, nc)].revealed) reveal(nr, nc);
      });
    }
  }

  // Chord: click a satisfied number to reveal its unflagged neighbours.
  function chord(r, c) {
    const cell = cells[idx(r, c)];
    if (!cell.revealed) return;
    let flagged = 0;
    forNeighbors(r, c, (nr, nc) => { if (cells[idx(nr, nc)].flagged) flagged++; });
    if (!chordOpens(cell.count, flagged)) return;
    forNeighbors(r, c, (nr, nc) => {
      const n = cells[idx(nr, nc)];
      if (!n.revealed && !n.flagged) reveal(nr, nc);
    });
    checkWin();
    refreshDot();
  }

  function flag(r, c) {
    const cell = cells[idx(r, c)];
    if (cell.revealed) return;
    if (!placed) return;   // no flagging before the board exists
    cell.flagged = !cell.flagged;
    cell.pop = 1;
    flags += cell.flagged ? 1 : -1;
    sfx('rotate');
    updateHud();
    refreshDot();
  }

  function lose(mr, mc) {
    state = 'lost';
    lastFace = '💥';
    shake = 14; flash = 30;
    sfx('die');
    if (window.Effects) Effects.shakeCanvas(canvas, 8, 350);
    // Reveal all mines.
    for (const cell of cells) if (cell.mine) cell.revealed = true;
    cells[idx(mr, mc)].hitMine = true;
    updateHud();
  }

  function checkWin() {
    if (state !== 'playing') return;
    // Win when every non-mine cell is revealed.
    if (hiddenSafe(cells) > 0) return;
    state = 'won';
    lastFace = '😎';
    sfx('bonus');
    // Auto-flag remaining mines for a clean finish.
    for (const cell of cells) if (cell.mine && !cell.flagged) { cell.flagged = true; flags++; }
    burstConfetti();
    saveBest();
    if (dailyRun && typeof Daily !== 'undefined') {
      const line = Daily.result('minesweeper', Math.max(1, Math.floor(elapsed / 1000)), 'min');
      setStatus(line.replace(/&[a-z]+;/g, ' '));
    }
    updateHud();
  }

  // A best time is a whole number of seconds, or no record. "+v" turned
  // "nope" into NaN (and the HUD printed "NaNs") and turned "-1" into a
  // record no real clear could beat, because every time is greater.
  function readBest(raw) {
    if (raw == null) return null;
    const text = String(raw).trim();
    if (!/^\d+$/.test(text)) return null;
    const n = Number(text);
    return Number.isSafeInteger(n) ? n : null;
  }
  function beatsBest(secs, prev) {
    if (!Number.isSafeInteger(secs) || secs < 0) return false;
    return prev == null || secs < prev;
  }

  // A hidden tab stops delivering frames. The next timestamp is the whole
  // absence; billing it turned a phone-lock into a ruined best time.
  // A slow frame, up to a second, still counts.
  function clockGap(dt) {
    if (!Number.isFinite(dt) || dt < 0 || dt > 1000) return 0;
    return dt;
  }

  function saveBest() {
    const key = 'mines-best-' + diff;
    const secs = Math.floor(elapsed / 1000);
    let prev = null;
    try { prev = readBest(localStorage.getItem(key)); } catch (e) {}
    if (beatsBest(secs, prev)) {
      try { localStorage.setItem(key, String(secs)); } catch (e) {}
    }
  }
  function bestTime() {
    try { return readBest(localStorage.getItem('mines-best-' + diff)); } catch (e) { return null; }
  }

  function burstConfetti() {
    const w = cols * CELL;
    const colors = ['#3FB950', '#58A6FF', '#F7C948', '#F778BA', '#BC8CFF'];
    for (let i = 0; i < 90; i++) {
      confetti.push({
        x: Math.random() * w, y: -10 - Math.random() * 40,
        vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 3,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 90 + Math.random() * 60,
      });
    }
  }

  // ---- loop + draw ----
  function startLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    let last = performance.now();
    const frame = (now) => {
      const dt = now - last; last = now;
      rafId = requestAnimationFrame(frame);
      if (!viewActive()) return;
      if (state === 'playing') elapsed += clockGap(dt);
      if (shake > 0) shake *= 0.86;
      if (flash > 0) flash -= 1;
      for (let i = confetti.length - 1; i >= 0; i--) {
        const p = confetti[i];
        p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.rot += p.vr; p.life -= 1;
        if (p.life <= 0 || p.y > rows * CELL + 20) confetti.splice(i, 1);
      }
      for (const cell of cells) if (cell.pop > 0) cell.pop = Math.max(0, cell.pop - 0.08);
      draw();
      // live timer text
      const t = document.getElementById('mines-time');
      if (t) t.textContent = Math.floor(elapsed / 1000);
    };
    rafId = requestAnimationFrame(frame);
  }

  function draw() {
    const w = cols * CELL, h = rows * CELL;
    ctx.save();
    if (shake > 0.5) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(-20, -20, w + 40, h + 40);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = cells[idx(r, c)];
        const x = c * CELL, y = r * CELL;
        const pop = cell.pop || 0;
        const inset = pop * 2;

        if (cell.revealed) {
          if (cell.mine) {
            ctx.fillStyle = cell.hitMine ? '#7d1e1e' : '#30363d';
            ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
            ctx.fillStyle = cell.hitMine ? '#ff5c5c' : '#c9d1d9';
            ctx.beginPath();
            ctx.arc(x + CELL / 2, y + CELL / 2, CELL * 0.22, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = '#161b22';
            ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
            if (cell.count > 0) {
              ctx.fillStyle = NUM_COLORS[cell.count];
              ctx.font = 'bold ' + Math.floor(CELL * 0.6) + 'px JetBrains Mono, monospace';
              ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
              ctx.fillText(cell.count, x + CELL / 2, y + CELL / 2 + 1);
            }
          }
        } else {
          // Raised unrevealed tile with a subtle bevel.
          ctx.fillStyle = '#2b333d';
          ctx.fillRect(x + 1 + inset, y + 1 + inset, CELL - 2 - inset * 2, CELL - 2 - inset * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.07)';
          ctx.fillRect(x + 1 + inset, y + 1 + inset, CELL - 2 - inset * 2, 3);
          if (cell.flagged) {
            ctx.font = Math.floor(CELL * 0.55) + 'px sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('🚩', x + CELL / 2, y + CELL / 2 + 1);
          }
          if (dotMark && dotMark.r === r && dotMark.c === c) {
            ctx.strokeStyle = '#7ee0ff';
            ctx.lineWidth = 2;
            ctx.shadowColor = '#7ee0ff';
            ctx.shadowBlur = 8;
            ctx.strokeRect(x + 3, y + 3, CELL - 6, CELL - 6);
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#7ee0ff';
            ctx.font = '700 9px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'alphabetic';
            ctx.fillText('Dot', x + CELL / 2, y + 11);
          }
        }
      }
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';

    if (aim && state !== 'won' && state !== 'lost') {
      ctx.strokeStyle = '#f2c14e';
      ctx.lineWidth = 2;
      ctx.strokeRect(aim.c * CELL + 2, aim.r * CELL + 2, CELL - 4, CELL - 4);
    }

    // Confetti (win)
    for (const p of confetti) {
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color; ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 40));
      ctx.fillRect(-3, -2, 6, 4);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    if (flash > 0) { ctx.fillStyle = 'rgba(248,81,73,' + (flash / 30 * 0.22) + ')'; ctx.fillRect(0, 0, w, h); }
    ctx.restore();

    if (state === 'ready') {
      ctx.fillStyle = 'rgba(13,17,23,0.28)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f4efe4';
      ctx.font = '700 ' + Math.min(18, Math.max(13, w * 0.038)) + 'px Inter, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Click a square to start', w / 2, h / 2);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }

    if (state === 'won' || state === 'lost') {
      ctx.fillStyle = state === 'won' ? 'rgba(63,185,80,0.12)' : 'rgba(248,81,73,0.10)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f4efe4';
      ctx.font = 'bold ' + Math.min(34, w * 0.07) + 'px JetBrains Mono, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(state === 'won' ? 'CLEARED' : 'BOOM', w / 2, h / 2 - 10);
      ctx.font = '14px Inter, sans-serif'; ctx.fillStyle = '#d5deea';
      ctx.fillText('Press R or click the field to play again', w / 2, h / 2 + 18);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }
  }

  // The daily verdict lands in the HUD, not in a dismissable overlay, so
  // nothing retires it on its own — every fresh board has to clear it, or
  // yesterday's clear time hangs over a run it has nothing to do with.
  function setStatus(msg) {
    const st = document.getElementById('mines-status');
    if (st) st.textContent = msg || '';
  }

  function updateHud() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('mines-count', Math.max(0, mineCount - flags));
    const face = document.getElementById('mines-face');
    if (face) face.textContent = lastFace;
    const b = bestTime();
    set('mines-best', b == null ? '—' : b + 's');
    const next = document.getElementById('mines-next');
    if (next) {
      next.textContent = state === 'ready'
        ? 'Click a square to start'
        : (state === 'playing' ? 'Click to reveal' : 'Press R or click the field to play again');
    }
  }

  function syncControls() {
    document.querySelectorAll('.mines-diff-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.diff === diff);
      btn.classList.remove('primary');
    });
    updateHud();
  }

  function destroy() {
    // Loop lives for the page's lifetime (init runs once) and no-ops while
    // hidden — nothing to tear down but the confetti/shake, which fade out.
    confetti = []; shake = 0; flash = 0;
    dailyRun = false;
    if (typeof Daily !== 'undefined') Daily.disarm('minesweeper');
  }

  return {
    init, newGame, setDifficulty, toggleFlagMode, destroy,
    rules: {
      diffs: DIFFS, safeZone, minesAround, chordOpens, hiddenSafe, readBest, beatsBest, clockGap, sameCell,
      dotHint, dotNote, dot: DOT,
    },
  };
})();
