/* ============================================
   2048 — slide & merge. Canvas board with a
   slide tween and pop on spawn/merge. Arrow keys /
   WASD / swipe. Score + best; win at 2048, keep going.
   Follows the arcade module pattern.
   ============================================ */

const Game2048 = (() => {
  const N = 4;
  const GAP = 12, CELL = 108, PAD = 14;
  const SIZE = PAD * 2 + N * CELL + (N - 1) * GAP; // board pixel size
  const TILE_COLORS = {
    2: '#1f6feb', 4: '#388bfd', 8: '#3fb950', 16: '#d29922', 32: '#f0883e',
    64: '#f85149', 128: '#f778ba', 256: '#a371f7', 512: '#22d3ee',
    1024: '#facc15', 2048: '#ffd700',
  };

  let canvas, ctx;
  let grid;          // N×N of values (0 empty)
  let score, best, won, over, running;
  let anim = null;   // { t, dur, moves:[{val,fr,fc,tr,tc,merge}], spawn:{r,c}, merged:[{r,c}] }
  let raf, lastT;
  let queuedDir = null;    // input buffered while the slide animation runs
  let winBannerUntil = 0;  // one-time "you made 2048" banner deadline
  let undoState = null;    // P5: pre-move snapshot, one step deep
  let plyLevel = 'fair';
  let plyDry = 0;
  let plyMark = null;
  // Ply names one slide after a run of moves that do not merge, then waits.
  // They never move a tile.
  const PLY = {
    quiet: { id: 'quiet', wait: 6 },
    fair: { id: 'fair', wait: 3 },
    sharp: { id: 'sharp', wait: 1 },
  };
  const PLY_DIRS = ['L', 'U', 'R', 'D'];
  const PLY_WORD = { L: 'left', U: 'up', R: 'right', D: 'down' };

  function init() {
    canvas = document.getElementById('g2048-canvas');
    if (!canvas) return;
    // Size the backing store to CSS px * devicePixelRatio for crisp HiDPI
    // rendering; game logic keeps using the SIZE (CSS/logical) coords.
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = SIZE * dpr; canvas.height = SIZE * dpr;
    canvas.style.width = SIZE + 'px';
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    canvas.style.touchAction = 'none'; // swipes drive the board, not page scroll
    best = Utils.highScore.load('g2048-best');
    plyLevel = loadPly();
    const plySel = document.getElementById('g2048-ply-level');
    if (plySel) {
      plySel.value = plyLevel;
      if (!plySel.dataset.bound) {
        plySel.dataset.bound = '1';
        plySel.addEventListener('change', () => setPly(plySel.value));
      }
    }
    newGame(false);

    // Bind input once — init() runs on every view entry, so guard against
    // stacking duplicate listeners (which would leak and multi-fire).
    if (!bound) {
      bound = true;
      document.addEventListener('keydown', Utils.whenViewActive('view-2048', onKey));
      canvas.addEventListener('mousedown', onMouseDown);
      window.addEventListener('mouseup', onMouseUp);
      canvas.addEventListener('touchstart', onTouchStart, { passive: true });
      canvas.addEventListener('touchend', onTouchEnd, { passive: true });
      // G2048-1: the game-over card says "tap to play again", but the restart
      // tap lived on the canvas — and the card sits over the canvas, so on a
      // phone the tap landed on the card and died; the only way on was the
      // New Game button. Wire the card itself, as every other hub game with
      // that hint already does.
      const ov = document.getElementById('g2048-overlay');
      if (ov) ov.addEventListener('click', () => { if (over || !running) newGame(true); });
    }
    updateInfo();
    draw();
  }

  let bound = false, touchSX = 0, touchSY = 0, drag = null;
  function onMouseDown(e) {
    if (!running || over) { newGame(true); return; }
    drag = { x: e.clientX, y: e.clientY };
  }
  function onMouseUp(e) {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag = null;
    const view = document.getElementById('view-2048');
    if (!view || !view.classList.contains('active') || !running || over) return;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'R' : 'L');
    else move(dy > 0 ? 'D' : 'U');
  }
  function onTouchStart(e) { touchSX = e.touches[0].clientX; touchSY = e.touches[0].clientY; }
  function onTouchEnd(e) {
    const dx = e.changedTouches[0].clientX - touchSX, dy = e.changedTouches[0].clientY - touchSY;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) { if (over || !running) newGame(true); return; }
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'R' : 'L');
    else move(dy > 0 ? 'D' : 'U');
  }

  function onKey(e) {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === 'r' || e.key === 'R') { newGame(true); e.preventDefault(); return; }
    // Space / Enter (re)starts when idle or after game over — matches the overlay hint.
    if ((e.key === ' ' || e.key === 'Enter') && (over || !running)) { newGame(true); e.preventDefault(); return; }
    const map = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D',
      a: 'L', d: 'R', w: 'U', s: 'D', A: 'L', D: 'R', W: 'U', S: 'D' };
    if (e.key === 'z' || e.key === 'Z') { undo(); e.preventDefault(); return; }
    const dir = map[e.key];
    if (dir) {
      if (!running && !over) newGame(true);
      move(dir);
      e.preventDefault();
    }
  }

  function newGame(run) {
    clearTimeout(overTimer);
    grid = Array.from({ length: N }, () => Array(N).fill(0));
    score = 0; won = false; over = false;
    anim = null; queuedDir = null; winBannerUntil = 0;
    mergedCells = null; undoState = null;
    plyDry = 0; plyMark = null;
    dailyRun = (typeof Daily !== 'undefined') && Daily.begin('game2048');
    addRandom(); addRandom();
    running = run !== false;
    const ov = document.getElementById('g2048-overlay');
    if (ov) ov.style.display = 'none';
    updateInfo();
    ensureLoop();
    draw();
  }
  function start() { newGame(true); }

  // Daily-challenge plumbing (SITE-3): tile spawns are 2048's only
  // randomness, so the seeded stream makes the whole run shared-fate.
  let dailyRun = false;
  function drand() { return (typeof Daily !== 'undefined') ? Daily.rand('game2048') : Math.random(); }

  function addRandom() {
    const empty = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!grid[r][c]) empty.push([r, c]);
    if (!empty.length) return null;
    const [r, c] = empty[Math.floor(drand() * empty.length)];
    grid[r][c] = drand() < 0.9 ? 2 : 4;
    return { r, c };
  }

  // Compress one line toward index 0. A tile merges at most once per slide,
  // so 2+2+2+2 becomes 4+4 and never 8. `made2048` is a result, not a write
  // to the live `won` flag — the caller decides when the game has been won.
  function compressLine(line) {
    const nz = [];
    line.forEach((v, i) => { if (v) nz.push({ v, i }); });
    const out = [0, 0, 0, 0], moves = [];
    let pos = 0, gained = 0, made2048 = false;
    for (let k = 0; k < nz.length; k++) {
      if (k + 1 < nz.length && nz[k + 1].v === nz[k].v) {
        const val = nz[k].v * 2;
        out[pos] = val;
        gained += val;
        if (val === 2048) made2048 = true;
        moves.push({ from: nz[k].i, to: pos, val: nz[k].v, merge: true });
        moves.push({ from: nz[k + 1].i, to: pos, val: nz[k].v, merge: true });
        k++; pos++;
      } else {
        out[pos] = nz[k].v;
        moves.push({ from: nz[k].i, to: pos, val: nz[k].v, merge: false });
        pos++;
      }
    }
    return { out, moves, gained, made2048 };
  }

  // Map a line index + row number into grid (r,c) for a given direction.
  function coord(dir, lineNo, idx) {
    switch (dir) {
      case 'L': return [lineNo, idx];
      case 'R': return [lineNo, N - 1 - idx];
      case 'U': return [idx, lineNo];
      case 'D': return [N - 1 - idx, lineNo];
    }
  }
  function applySlide(source, dir) {
    const allMoves = [];
    const mergedTo = [];
    let gained = 0;
    let changed = false;
    let made2048 = false;
    const next = Array.from({ length: N }, () => Array(N).fill(0));
    for (let lineNo = 0; lineNo < N; lineNo++) {
      const line = [];
      for (let i = 0; i < N; i++) {
        const [r, c] = coord(dir, lineNo, i);
        line.push(source[r][c]);
      }
      const { out, moves, gained: g, made2048: made } = compressLine(line);
      gained += g;
      if (made) made2048 = true;
      for (let i = 0; i < N; i++) {
        const [r, c] = coord(dir, lineNo, i);
        next[r][c] = out[i];
      }
      moves.forEach(m => {
        const [fr, fc] = coord(dir, lineNo, m.from);
        const [tr, tc] = coord(dir, lineNo, m.to);
        if (fr !== tr || fc !== tc || m.merge) changed = true;
        allMoves.push({ val: m.val, fr, fc, tr, tc, merge: m.merge });
        if (m.merge && !mergedTo.some(t => t.r === tr && t.c === tc)) mergedTo.push({ r: tr, c: tc });
      });
    }
    return { next, allMoves, mergedTo, gained, changed, made2048 };
  }

  function plyHint(source) {
    let best = null;
    for (let i = 0; i < PLY_DIRS.length; i++) {
      const dir = PLY_DIRS[i];
      const slide = applySlide(source, dir);
      if (!slide.changed) continue;
      let empty = 0;
      let max = 0;
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const v = slide.next[r][c];
          if (!v) empty++;
          if (v > max) max = v;
        }
      }
      let corner = 0;
      if (slide.next[0][0] === max || slide.next[0][N - 1] === max || slide.next[N - 1][0] === max || slide.next[N - 1][N - 1] === max) corner = 1;
      const rank = slide.gained * 100 + empty + corner * 3;
      if (!best || rank > best.rank) best = { dir, rank };
    }
    return best ? best.dir : null;
  }

  function plyNote(dir, ready) {
    if (!ready) return 'Ply is watching.';
    if (!dir) return 'Ply sees no slide.';
    return 'Ply: slide ' + (PLY_WORD[dir] || dir) + '.';
  }

  function paintPly() {
    const el = document.getElementById('g2048-ply');
    if (!el) return;
    const wait = (PLY[plyLevel] || PLY.fair).wait;
    el.textContent = plyNote(plyMark, plyDry >= wait || !!plyMark);
  }

  function refreshPly(dir, gained) {
    if (plyMark) { plyMark = null; plyDry = 0; }
    else if (gained > 0) plyDry = 0;
    else plyDry++;
    const wait = (PLY[plyLevel] || PLY.fair).wait;
    if (!plyMark && plyDry >= wait && running && !over) plyMark = plyHint(grid);
    paintPly();
  }

  function loadPly() {
    try {
      const saved = localStorage.getItem('g2048-ply');
      if (saved === 'quiet' || saved === 'fair' || saved === 'sharp') return saved;
    } catch (e) { /* private mode */ }
    return 'fair';
  }

  function setPly(levelId) {
    if (!PLY[levelId]) return;
    plyLevel = levelId;
    try { localStorage.setItem('g2048-ply', levelId); } catch (e) { /* private mode */ }
    const sel = document.getElementById('g2048-ply-level');
    if (sel && sel.value !== levelId) sel.value = levelId;
    const wait = PLY[levelId].wait;
    if (!plyMark && running && !over && plyDry >= wait) plyMark = plyHint(grid);
    paintPly();
    if (ctx) draw();
  }

  function move(dir) {
    if (!running || over) return;
    // Mid-slide inputs aren't dropped — remember the last one and replay it
    // as soon as the animation clears.
    if (anim) { queuedDir = dir; return; }
    const wasWon = won;
    const slide = applySlide(grid, dir);
    if (slide.made2048) won = true;
    const { next, allMoves, mergedTo, gained, changed } = slide;
    if (!changed) return;

    // One-step undo: remember the board we're leaving. Daily runs never
    // get a snapshot — a shared-fate score with take-backs isn't one.
    undoState = dailyRun ? null : { grid: grid.map(row => row.slice()), score, won, dry: plyDry, mark: plyMark };

    score += gained;
    // Victory jingle only on the move that first reaches 2048; merges otherwise.
    if (gained > 0) SFX_play((won && !wasWon) ? 'clear' : 'bonus'); else SFX_play('move');
    // One-time win banner on the move that first makes 2048 — play continues.
    if (won && !wasWon) winBannerUntil = performance.now() + 2600;
    best = Utils.highScore.save('g2048-best', score, best);

    // Commit the model, then animate the slide from old positions.
    grid = next;
    const spawn = addRandom();
    refreshPly(dir, gained);
    anim = { t: 0, dur: 90, moves: allMoves, spawn, merged: mergedTo, start: performance.now() };
    updateInfo();
    ensureLoop();

    // After the slide, check for game over.
    if (isStuck()) endGameSoon();
  }

  let overTimer = null;
  function endGameSoon() { clearTimeout(overTimer); overTimer = setTimeout(() => { if (isStuck()) endGame(); }, 160); }

  function isStuck() {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (!grid[r][c]) return false;
      if (c + 1 < N && grid[r][c] === grid[r][c + 1]) return false;
      if (r + 1 < N && grid[r][c] === grid[r + 1][c]) return false;
    }
    return true;
  }

  function endGame() {
    over = true; running = false;
    SFX_play('over');
    best = Utils.highScore.save('g2048-best', score, best);
    const lines = ['Score: ' + score];
    if (dailyRun && typeof Daily !== 'undefined') lines.push(Daily.result('game2048', score));
    Utils.showGameOver('g2048-overlay', {
      lines,
      hint: 'Press SPACE or tap to play again',
    });
  }

  const SFX_play = Utils.sfx;

  // Take back the last move — one step only, and a lifesaver AFTER a
  // game-over too (un-losing is the whole point of a mercy feature).
  function undo() {
    if (!undoState || anim || dailyRun) return;
    clearTimeout(overTimer);
    grid = undoState.grid.map(row => row.slice());
    score = undoState.score;
    won = undoState.won;
    plyDry = undoState.dry || 0;
    plyMark = undoState.mark || null;
    undoState = null;
    over = false; running = true;
    queuedDir = null; spawnCell = null; mergedCells = null; winBannerUntil = 0;
    const ov = document.getElementById('g2048-overlay');
    if (ov) ov.style.display = 'none';
    SFX_play('move');
    updateInfo();
    draw();
  }

  function updateInfo() {
    const s = document.getElementById('g2048-score'), b = document.getElementById('g2048-best');
    if (s) s.textContent = score;
    if (b) b.textContent = best;
    paintPly();
    const u = document.getElementById('g2048-undo-btn');
    if (u) u.disabled = !undoState || dailyRun;
    paintCta();
  }

  function paintCta() {
    const startBtn = document.querySelector('#view-2048 .game-controls button[data-key="R"]');
    const undoBtn = document.getElementById('g2048-undo-btn');
    const idle = !running || over;
    const canUndo = !idle && !!undoState && !dailyRun;
    if (startBtn) startBtn.classList.toggle('primary', idle || !canUndo);
    if (undoBtn) undoBtn.classList.toggle('primary', canUndo);
  }

  function cellXY(r, c) { return [PAD + c * (CELL + GAP), PAD + r * (CELL + GAP)]; }

  function ease(t) { return 1 - Math.pow(1 - t, 3); }

  let spawnCell = null, spawnAt = 0;
  let mergedCells = null, mergedAt = 0;

  function ensureLoop() { if (!raf) { lastT = performance.now(); loop(); } }
  function loop() {
    raf = requestAnimationFrame(loop);
    draw();
  }

  function drawTile(x, y, val, scale) {
    const s = CELL * scale, off = (CELL - s) / 2;
    ctx.fillStyle = TILE_COLORS[val] || '#ffd700';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = val >= 128 ? 16 : 8;
    roundRect(x + off, y + off, s, s, 8); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = val <= 4 ? '#dbeafe' : '#0d1117';
    const fs = val < 100 ? 40 : val < 1000 ? 32 : 26;
    ctx.font = '800 ' + Math.round(fs * scale) + 'px JetBrains Mono, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(val), x + CELL / 2, y + CELL / 2 + 1);
  }

  function draw() {
    if (!ctx) return;
    // board bg
    ctx.fillStyle = '#0d1117'; ctx.fillRect(0, 0, SIZE, SIZE);
    roundRect(2, 2, SIZE - 4, SIZE - 4, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.03)'; ctx.fill();
    // empty cells
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const [x, y] = cellXY(r, c);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      roundRect(x, y, CELL, CELL, 8); ctx.fill();
    }

    const nowMs = performance.now();
    let sliding = false;
    if (anim) {
      const t = Math.min(1, (nowMs - anim.start) / anim.dur);
      const e = ease(t);
      sliding = t < 1;
      for (const m of anim.moves) {
        const [fx, fy] = cellXY(m.fr, m.fc);
        const [tx, ty] = cellXY(m.tr, m.tc);
        drawTile(fx + (tx - fx) * e, fy + (ty - fy) * e, m.val, 1);
      }
      if (!sliding) {
        spawnCell = anim.spawn; spawnAt = nowMs;
        mergedCells = anim.merged && anim.merged.length ? anim.merged : null; mergedAt = nowMs;
        anim = null;
      }
    }

    if (!sliding) {
      const popActive = spawnCell && nowMs - spawnAt < 130;
      const mergePop = mergedCells && nowMs - mergedAt < 160;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const v = grid[r][c];
        if (!v) continue;
        const [x, y] = cellXY(r, c);
        let scale = 1;
        if (popActive && spawnCell.r === r && spawnCell.c === c) {
          scale = 0.3 + 0.7 * ease((nowMs - spawnAt) / 130);
        } else if (mergePop && mergedCells.some(m => m.r === r && m.c === c)) {
          // Scale-overshoot bounce on the tile the merge landed in.
          scale = 1 + 0.22 * Math.sin(Math.PI * ((nowMs - mergedAt) / 160));
        }
        drawTile(x, y, v, scale);
      }
    }

    // One-time win banner — announces 2048 without ending the run.
    if (winBannerUntil && nowMs < winBannerUntil) {
      ctx.globalAlpha = Math.min(1, (winBannerUntil - nowMs) / 400);
      ctx.fillStyle = 'rgba(13,17,23,0.85)';
      roundRect(SIZE / 2 - 190, SIZE / 2 - 46, 380, 92, 12); ctx.fill();
      ctx.fillStyle = '#ffd700'; ctx.font = "800 26px 'JetBrains Mono', monospace";
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('YOU MADE 2048!', SIZE / 2, SIZE / 2 - 12);
      ctx.font = '14px Inter, sans-serif'; ctx.fillStyle = '#E6EDF3';
      ctx.fillText('Keep going?', SIZE / 2, SIZE / 2 + 20);
      ctx.globalAlpha = 1;
    } else if (winBannerUntil && nowMs >= winBannerUntil) {
      winBannerUntil = 0;
    }

    if (running && !over && plyMark) {
      const mid = SIZE / 2;
      const spot = { L: [22, mid], R: [SIZE - 22, mid], U: [mid, 22], D: [mid, SIZE - 22] }[plyMark];
      const rot = { L: Math.PI, R: 0, U: -Math.PI / 2, D: Math.PI / 2 }[plyMark];
      ctx.save();
      ctx.translate(spot[0], spot[1]);
      ctx.rotate(rot);
      ctx.fillStyle = '#7ee0ff';
      ctx.shadowColor = '#7ee0ff';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, 9);
      ctx.lineTo(-8, -9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#7ee0ff';
      ctx.font = '700 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Ply', spot[0], spot[1] + (plyMark === 'D' ? -16 : 18));
    }

    // idle prompt
    if (!running && !over) {
      ctx.fillStyle = 'rgba(13,17,23,0.93)'; ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.fillStyle = '#f4efe4'; ctx.font = "800 26px 'JetBrains Mono', monospace";
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('2048', SIZE / 2, SIZE / 2 - 16);
      ctx.font = '15px Inter, sans-serif'; ctx.fillStyle = '#d5deea';
      ctx.fillText('Tap or press an arrow to start', SIZE / 2, SIZE / 2 + 16);
      ctx.fillText('Then slide to combine matching tiles', SIZE / 2, SIZE / 2 + 38);
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';

    // Replay an input that arrived mid-slide, now that the board is settled.
    if (!anim && queuedDir) { const dir = queuedDir; queuedDir = null; move(dir); }

    // Stop the loop when fully static (nothing sliding, no pop or banner in flight).
    const popActive = spawnCell && nowMs - spawnAt < 130;
    const mergePop = mergedCells && nowMs - mergedAt < 160;
    if (!anim && !sliding && !popActive && !mergePop && !winBannerUntil) { cancelAnimationFrame(raf); raf = null; }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function destroy() {
    cancelAnimationFrame(raf); raf = null; clearTimeout(overTimer);
    dailyRun = false;
    if (typeof Daily !== 'undefined') Daily.disarm('game2048');
    // The shell re-inits a view only once, and won't redraw on return — so
    // paint the idle "tap to start" state now, else a frozen frame shows.
    running = false; over = false;
    const ov = document.getElementById('g2048-overlay'); if (ov) ov.style.display = 'none';
    draw();
  }

  return {
    init, start, destroy, undo, setPly,
    rules: { size: N, compressLine, applySlide, plyHint, plyNote, ply: PLY },
  };
})();
