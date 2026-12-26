/* ============================================
   TETRIS — Classic block-stacking game
   ============================================ */

const TetrisGame = (() => {
  const CELL = 30;
  const COLS = 10;
  const ROWS = 20;
  const WIDTH  = COLS * CELL;
  const HEIGHT = ROWS * CELL;

  const PIECES = {
    I: { shape: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], color: '#58A6FF' },
    O: { shape: [[1,1],[1,1]],                              color: '#F0D000' },
    T: { shape: [[0,1,0],[1,1,1],[0,0,0]],                  color: '#6C63FF' },
    S: { shape: [[0,1,1],[1,1,0],[0,0,0]],                  color: '#3FB950' },
    Z: { shape: [[1,1,0],[0,1,1],[0,0,0]],                  color: '#F85149' },
    J: { shape: [[1,0,0],[1,1,1],[0,0,0]],                  color: '#F778BA' },
    L: { shape: [[0,0,1],[1,1,1],[0,0,0]],                  color: '#F0A500' },
  };
  const PIECE_KEYS = Object.keys(PIECES);

  let canvas, ctx, nextCanvas, nextCtx, holdCanvas, holdCtx;
  let nextQ = [];   // 3-piece preview queue (P4) — bag order untouched
  let board, current, held;
  let score, highScore, level, linesCleared;
  // P8: consecutive-clear combo + back-to-back Tetris bonus.
  let combo = 0, lastWasTetris = false, bonusFlash = null;
  let gameLoop, running, gameOver, canHold, paused;
  let bag = [];
  let clearingRows = null;   // rows flashing white before they collapse
  let clearTimer = null;
  let sparks = [], sparkRaf = null;
  const sfx = Utils.sfx;

  // Daily-challenge plumbing (SITE-3): the bag shuffle is the ONLY layout
  // randomness Tetris has, so a seeded stream gives everyone the same
  // piece sequence. Line-clear sparks stay on Math.random.
  let dailyRun = false;
  function drand() { return (typeof Daily !== 'undefined') ? Daily.rand('tetris') : Math.random(); }

  // 7-bag randomiser for fair piece distribution
  function drawFromBag() {
    if (bag.length === 0) {
      bag = [...PIECE_KEYS];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(drand() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    const type = bag.pop();
    const p = PIECES[type];
    return {
      type,
      shape: p.shape.map(r => [...r]),
      color: p.color,
      x: Math.floor((COLS - p.shape[0].length) / 2),
      y: 0,
    };
  }

  function freshPiece(type) {
    const p = PIECES[type];
    return {
      type,
      shape: p.shape.map(r => [...r]),
      color: p.color,
      x: Math.floor((COLS - p.shape[0].length) / 2),
      y: 0,
    };
  }

  function init() {
    canvas     = document.getElementById('tetris-canvas');
    nextCanvas = document.getElementById('tetris-next-canvas');
    holdCanvas = document.getElementById('tetris-hold-canvas');
    if (!canvas) return;

    // Size the backing store to CSS px * devicePixelRatio for crisp HiDPI
    // rendering; game logic keeps using WIDTH/HEIGHT (CSS/logical) coords.
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width  = WIDTH * dpr;
    canvas.height = HEIGHT * dpr;
    canvas.style.width = WIDTH + 'px';
    ctx     = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    nextCtx = nextCanvas ? nextCanvas.getContext('2d') : null;
    holdCtx = holdCanvas ? holdCanvas.getContext('2d') : null;

    highScore = Utils.highScore.load('tetris-high');
    board = createBoard();
    running = gameOver = paused = false;
    score = level = 0; linesCleared = 0;
    current = held = null; nextQ = [];
    bag = [];

    updateInfo();
    syncPauseBtn();
    draw();
    drawPreview(nextCtx, null);
    drawPreview(holdCtx, null);

    canvas.tabIndex = -1;
    document.addEventListener('keydown', Utils.whenViewActive('view-tetris', handleKey));

    // Basic touch support: swipe to move/drop, tap to rotate
    let tx = 0, ty = 0;
    canvas.addEventListener('touchstart', e => {
      tx = e.touches[0].clientX;
      ty = e.touches[0].clientY;
    }, { passive: true });
    canvas.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - tx;
      const dy = e.changedTouches[0].clientY - ty;
      if (!running) { start(); return; }
      if (paused) return;
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
        rotateCW(); // tap = rotate
      } else if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 20) move(1, 0); else if (dx < -20) move(-1, 0);
      } else {
        if (dy > 30) hardDrop(); else if (dy < -30) rotateCW();
      }
      draw(); updateInfo();
    }, { passive: true });
    // Laptop play is mouse-first. A click on the well starts a run the
    // same way Space does, without turning a later click into a rotate.
    canvas.addEventListener('pointerup', e => {
      if (e.pointerType !== 'mouse') return;
      if (!running) start();
    });
    const overlay = document.getElementById('tetris-overlay');
    if (overlay && !overlay.dataset.restartBound) {
      overlay.dataset.restartBound = '1';
      overlay.addEventListener('click', () => { if (gameOver) start(); });
    }
  }

  function createBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function rotateMat(shape) {
    const R = shape.length, C = shape[0].length;
    return Array.from({ length: C }, (_, c) =>
      Array.from({ length: R }, (_, r) => shape[R - 1 - r][c])
    );
  }

  // Pure overlap test. The live board is the usual field; the search the
  // tests run passes its own grid so a rotation can be checked without a canvas.
  function blocked(field, cols, rows, shape, px, py) {
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const nx = px + c, ny = py + r;
        if (nx < 0 || nx >= cols || ny >= rows) return true;
        if (ny < 0) continue;
        if (field[ny][nx]) return true;
      }
    }
    return false;
  }

  function collides(shape, px, py) {
    return blocked(board, COLS, ROWS, shape, px, py);
  }

  // Line-clear payout. `comboN` is the combo AFTER this clear (1 = first
  // clear). A back-to-back Tetris is 1.5×, then the combo adds on top.
  function linePoints(cleared, lvl, comboN, backToBack) {
    let pts = [0, 100, 300, 500, 800][Math.min(cleared, 4)] * lvl;
    if (cleared === 4 && backToBack) pts = Math.round(pts * 1.5);
    if (comboN > 1) pts += 50 * (comboN - 1) * lvl;
    return pts;
  }

  // A soft drop pays for a cell the piece actually entered. Holding down
  // on the floor, or tapping down while a line is flashing, used to add
  // a point per repeat even though nothing moved.
  function softDropAward(moved) {
    return moved ? 1 : 0;
  }

  function move(dx, dy) {
    if (!current) return false;
    if (!collides(current.shape, current.x + dx, current.y + dy)) {
      current.x += dx;
      current.y += dy;
      if (dx !== 0) sfx('move'); // horizontal only — gravity would spam it
      return true;
    }
    return false;
  }

  function tryRotate(rotated) {
    if (!current) return;
    const kicks = [0, 1, -1, 2, -2];
    for (const k of kicks) {
      if (!collides(rotated, current.x + k, current.y)) {
        current.shape = rotated;
        current.x += k;
        sfx('rotate');
        return;
      }
    }
  }

  function rotateCW()  { if (current) tryRotate(rotateMat(current.shape)); }
  function rotateCCW() { if (current) tryRotate(rotateMat(rotateMat(rotateMat(current.shape)))); }

  function ghostRow() {
    if (!current) return 0;
    let y = current.y;
    while (!collides(current.shape, current.x, y + 1)) y++;
    return y;
  }

  function hardDrop() {
    if (!current) return;
    let dropped = 0;
    while (!collides(current.shape, current.x, current.y + 1)) {
      current.y++; dropped++;
    }
    score += dropped * 2;
    lock();
  }

  function lock() {
    if (!current) return;
    cancelLock(); lockResets = 0;
    for (let r = 0; r < current.shape.length; r++) {
      for (let c = 0; c < current.shape[r].length; c++) {
        if (!current.shape[r][c]) continue;
        const ny = current.y + r;
        if (ny < 0) { endGame(); return; }
        board[ny][current.x + c] = current.color;
      }
    }
    sfx('lock');
    clearLines();
  }

  // Render the 3-piece queue stacked in the next canvas; the on-deck
  // piece full-strength, the two behind it dimmed.
  function drawNextQueue() {
    if (!nextCtx) return;
    const W = nextCanvas.width, H = nextCanvas.height;
    nextCtx.fillStyle = '#0d1117';
    nextCtx.fillRect(0, 0, W, H);
    const slotH = Math.floor(H / 3);
    for (let i = 0; i < 3; i++) {
      if (!nextQ[i]) continue;
      nextCtx.globalAlpha = i === 0 ? 1 : 0.55;
      drawPreview(nextCtx, nextQ[i], { x: 0, y: i * slotH, w: W, h: slotH });
    }
    nextCtx.globalAlpha = 1;
  }

  function spawnNext() {
    cancelLock(); lockResets = 0;
    canHold = true;
    current = nextQ.shift();
    nextQ.push(drawFromBag());
    drawNextQueue();
    if (collides(current.shape, current.x, current.y)) endGame();
  }

  function clearLines() {
    const full = [];
    for (let r = 0; r < ROWS; r++) {
      if (board[r].every(cell => cell !== null)) full.push(r);
    }
    if (!full.length) { combo = 0; spawnNext(); return; }
    sfx('clear');
    // Flash the rows white for a beat before collapsing them. The piece is
    // parked at null so the gravity interval no-ops until the collapse; the
    // one-shot timer then splices the rows and spawns the next piece.
    clearingRows = full;
    current = null;
    spawnClearSparks(full);
    Effects.shakeCanvas(canvas, 2 + full.length * 2, 140 + full.length * 60);
    draw();
    clearTimeout(clearTimer);
    clearTimer = setTimeout(collapseRows, 90);
  }

  function collapseRows() {
    if (window.EurekaFocus && window.EurekaFocus.held()) {
      clearTimer = setTimeout(collapseRows, 90);
      return;
    }
    if (!clearingRows) return;
    const cleared = clearingRows.length;
    // Ascending order: splice+unshift leaves rows below the removed row at
    // the same index, so the remaining (lower) full rows stay valid.
    for (const r of clearingRows) {
      board.splice(r, 1);
      board.unshift(Array(COLS).fill(null));
    }
    clearingRows = null;
    combo++;
    const pts = linePoints(cleared, level, combo, lastWasTetris);
    const tags = [];
    if (cleared === 4 && lastWasTetris) tags.push('B2B TETRIS ×1.5');
    lastWasTetris = cleared === 4;
    if (combo > 1) tags.push('COMBO ×' + combo);
    score += pts;
    if (tags.length) bonusFlash = { text: tags.join(' · ') + '  +' + pts, until: performance.now() + 1600 };
    linesCleared += cleared;
    const newLevel = Math.floor(linesCleared / 10) + 1;
    if (newLevel !== level) { level = newLevel; restartLoop(); }
    highScore = Utils.highScore.save('tetris-high', score, highScore);
    spawnNext();
    updateInfo();
    draw();
  }

  function reduceMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function stopSparks() {
    if (sparkRaf) { cancelAnimationFrame(sparkRaf); sparkRaf = null; }
    sparks = [];
  }

  function spawnClearSparks(rows) {
    if (reduceMotion()) return;
    for (const r of rows) {
      for (let c = 0; c < COLS; c++) {
        if (Math.random() < 0.65) {
          sparks.push({
            x: c * CELL + CELL / 2, y: r * CELL + CELL / 2,
            vx: (Math.random() - 0.5) * 4, vy: -1 - Math.random() * 3,
            life: 18 + Math.random() * 16, color: board[r][c] || '#E6EDF3',
          });
        }
      }
    }
    if (!sparkRaf) tickSparks();
  }

  function tickSparks() {
    sparkRaf = requestAnimationFrame(tickSparks);
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx; s.y += s.vy; s.vy += 0.15; s.life -= 1;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    draw();
    if (!sparks.length) { cancelAnimationFrame(sparkRaf); sparkRaf = null; }
  }

  function dropMs() { return Math.max(50, 1000 - (level - 1) * 90); }

  function restartLoop() {
    if (!running || paused) return;
    clearInterval(gameLoop);
    gameLoop = setInterval(autoDown, dropMs());
  }

  // ── Lock delay ────────────────────────────────────────────
  // A grounded piece gets a ~half-second grace window before locking, and a
  // successful move/rotate while grounded restarts it (capped, so you can't
  // stall forever). This is what makes tucks and slides possible.
  const LOCK_DELAY_MS = 480, LOCK_RESET_MAX = 8;
  let lockTimer = null, lockResets = 0;

  function grounded() { return !!current && collides(current.shape, current.x, current.y + 1); }

  function scheduleLock() {
    if (lockTimer !== null) return;
    lockTimer = setTimeout(() => {
      lockTimer = null;
      if (window.EurekaFocus && window.EurekaFocus.held()) { scheduleLock(); return; }
      if (running && grounded()) { lock(); draw(); updateInfo(); }
    }, LOCK_DELAY_MS);
  }
  function cancelLock() {
    if (lockTimer !== null) { clearTimeout(lockTimer); lockTimer = null; }
  }
  // Called after a player move/rotate: while grounded, each successful input
  // buys the lock window back — up to LOCK_RESET_MAX times per touchdown.
  function touchLockDelay() {
    if (!grounded()) { cancelLock(); lockResets = 0; return; }
    if (lockTimer !== null && lockResets < LOCK_RESET_MAX) {
      cancelLock(); lockResets++; scheduleLock();
    } else if (lockTimer === null) scheduleLock();
  }

  function autoDown() {
    if (window.EurekaFocus && window.EurekaFocus.held()) return;
    if (move(0, 1)) { cancelLock(); lockResets = 0; }
    else scheduleLock();
    draw(); updateInfo();
  }

  function holdPiece() {
    if (!canHold || !current) return;
    canHold = false;
    cancelLock(); lockResets = 0;
    const swapOut = freshPiece(current.type);
    if (held) {
      const swapIn = held;
      held = swapOut;
      current = swapIn;
    } else {
      held = swapOut;
      current = nextQ.shift();
      nextQ.push(drawFromBag());
      drawNextQueue();
    }
    drawPreview(holdCtx, held);
    if (collides(current.shape, current.x, current.y)) endGame();
    draw();
  }

  function coarsePointer() {
    return window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  }

  // A mouse click leaves New Game focused. Space then belongs to that
  // button, so a pause followed by Space starts a new run. Park focus
  // on the well after start, pause, and resume.
  function holdBoardFocus() {
    const active = document.activeElement;
    if (active && active !== canvas && typeof active.blur === 'function') {
      const tag = active.tagName;
      if (tag === 'BUTTON' || tag === 'A') active.blur();
    }
    if (canvas && typeof canvas.focus === 'function') {
      try { canvas.focus({ preventScroll: true }); } catch (err) { canvas.focus(); }
    }
  }

  function fitHudValue(el) {
    if (!el) return;
    el.style.fontSize = '';
    el.style.letterSpacing = '';
    if (el.scrollWidth <= el.clientWidth + 1) return;
    el.style.letterSpacing = '0';
    let size = parseFloat(window.getComputedStyle(el).fontSize) || 16;
    while (size > 9 && el.scrollWidth > el.clientWidth + 1) {
      size -= 0.5;
      el.style.fontSize = size + 'px';
    }
  }

  function laptopHud() {
    return window.matchMedia && window.matchMedia('(min-width: 1100px) and (min-height: 700px)').matches;
  }

  function syncPauseBtn() {
    const pauseBtn = document.getElementById('tetris-pause');
    if (!pauseBtn) return;
    pauseBtn.disabled = !running || gameOver;
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
  }

  function togglePause() {
    if (!running || gameOver) return;
    paused = !paused;
    const ov = document.getElementById('tetris-overlay');
    if (paused) {
      clearInterval(gameLoop);
      // Lock delay and the line-clear flash are clocks the drop interval
      // doesn't own. Freeze them too, or a grounded piece still locks
      // and a flashing row still collapses while the board says PAUSED.
      cancelLock();
      clearTimeout(clearTimer);
      if (ov) {
        ov.style.display = 'flex';
        const resume = coarsePointer() ? 'Tap Resume or the pad to resume' : 'Press Esc or P to resume';
        ov.innerHTML = `<h2>PAUSED</h2><p style="font-size:15px; color: #d5deea">${resume}</p>`;
      }
    } else {
      gameLoop = setInterval(autoDown, dropMs());
      if (clearingRows) clearTimer = setTimeout(collapseRows, 90);
      else if (grounded()) scheduleLock();
      if (ov) ov.style.display = 'none';
    }
    syncPauseBtn();
    holdBoardFocus();
  }

  function start() {
    bag = [];
    board = createBoard();
    score = 0; level = 1; linesCleared = 0;
    combo = 0; lastWasTetris = false; bonusFlash = null;
    held = null; canHold = true;
    gameOver = false; running = true; paused = false;
    cancelLock(); lockResets = 0;
    clearTimeout(clearTimer);
    clearInterval(gameLoop);
    clearingRows = null;
    stopSparks();
    dailyRun = (typeof Daily !== 'undefined') && Daily.begin('tetris');
    sfx('start');
    current = drawFromBag();
    nextQ = [drawFromBag(), drawFromBag(), drawFromBag()];
    drawNextQueue();
    drawPreview(holdCtx, null);

    const ov = document.getElementById('tetris-overlay');
    if (ov) ov.style.display = 'none';

    gameLoop = setInterval(autoDown, dropMs());
    syncPauseBtn();
    updateInfo(); draw();
    holdBoardFocus();
  }

  function endGame() {
    running = false; gameOver = true;
    sfx('over');
    clearInterval(gameLoop);
    cancelLock();
    // Persist the high score here too — drops (not just line clears) add points,
    // so a run's best score can land outside clearLines().
    const prevHigh = highScore;
    highScore = Utils.highScore.save('tetris-high', score, highScore);
    syncPauseBtn();
    if (highScore !== prevHigh) updateInfo();
    const lines = [`Score: ${score}`, `Level ${level} &middot; ${linesCleared} lines`];
    if (dailyRun && typeof Daily !== 'undefined') lines.push(Daily.result('tetris', score));
    Utils.showGameOver('tetris-overlay', {
      lines,
      hint: coarsePointer() ? 'Tap the board, or New Game' : 'Click, or press R or Space to play again',
    });
  }

  function isPlayKey(key) {
    return key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowDown' || key === 'ArrowUp'
      || key === ' ' || key === 'Enter'
      || key === 'a' || key === 'A' || key === 'd' || key === 'D' || key === 's' || key === 'S'
      || key === 'w' || key === 'W';
  }

  function handleKey(e) {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    // Tabbed buttons keep Space and Enter. A mouse click blurs the
    // button first, so those keys stay with the well.
    if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.key === 'r' || e.key === 'R') { if (!e.repeat) start(); e.preventDefault(); return; }
    if (!running && (e.key === ' ' || e.key === 'Enter')) { if (!e.repeat) start(); e.preventDefault(); return; }
    if (!running) {
      if (isPlayKey(e.key)) e.preventDefault();
      return;
    }
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      if (!e.repeat) togglePause();
      e.preventDefault();
      return;
    }
    if (paused) {
      if (isPlayKey(e.key)) e.preventDefault();
      return;
    }
    const heldMove = ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'a', 'A', 'd', 'D', 's', 'S'];
    if (heldMove.includes(e.key) || ['ArrowUp', ' ', 'w', 'W'].includes(e.key)) e.preventDefault();
    // One-shot actions must not fire on OS key auto-repeat: holding
    // Space delivered a hardDrop per repeat event, instantly locking
    // and free-falling every subsequent piece into a top-out (rotate
    // and hold had the same repeat bug). Held movement keys still
    // repeat — that's how left/right/soft-drop are meant to work.
    if (e.repeat && !heldMove.includes(e.key)) return;
    switch (e.key) {
      case 'ArrowLeft': case 'a': case 'A': if (move(-1, 0)) touchLockDelay(); break;
      case 'ArrowRight': case 'd': case 'D': if (move(1, 0)) touchLockDelay(); break;
      case 'ArrowDown': case 's': case 'S': {
        // Soft drop rides the lock delay too — landing softly no longer
        // slams the piece in place before you can slide it.
        const dropped = move(0, 1);
        if (dropped) { cancelLock(); lockResets = 0; }
        else scheduleLock();
        score += softDropAward(dropped);
        break;
      }
      case 'ArrowUp': case 'w': case 'W': case 'x': case 'X': rotateCW();  touchLockDelay(); break;
      case 'z': case 'Z':                 rotateCCW(); touchLockDelay(); break;
      // Falls through to the draw()/updateInfo() below like every other
      // action: returning early here left the board and the score showing
      // the pre-drop frame until gravity ticked (a full second at level 1).
      case ' ':  hardDrop(); break;
      case 'c': case 'C':   holdPiece(); break;
      default: return;
    }
    draw(); updateInfo();
  }

  // ── Rendering ──────────────────────────────────────────────

  function drawCell(c, x, y, color, size) {
    size = size || CELL;
    c.fillStyle = color;
    c.shadowColor = color;
    c.shadowBlur = 6;
    c.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.shadowBlur = 0;
    c.fillRect(x * size + 1, y * size + 1, size - 2, 3);
    c.fillRect(x * size + 1, y * size + 1, 3, size - 2);
  }

  function draw() {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 0.5;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, HEIGHT); ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(WIDTH, y * CELL); ctx.stroke();
    }

    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        if (board[r][c]) drawCell(ctx, c, r, board[r][c]);

    // White flash over rows about to collapse
    if (clearingRows) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const r of clearingRows) ctx.fillRect(0, r * CELL, WIDTH, CELL);
    }

    // Combo / back-to-back callout, fading out
    if (bonusFlash) {
      const left = bonusFlash.until - performance.now();
      if (left <= 0) bonusFlash = null;
      else {
        ctx.globalAlpha = Math.min(1, left / 500);
        ctx.fillStyle = '#F7C948';
        ctx.font = 'bold 15px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(bonusFlash.text, WIDTH / 2, 30);
        ctx.textAlign = 'left';
        ctx.globalAlpha = 1;
      }
    }

    // Line-clear sparks
    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, Math.min(1, s.life / 20));
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    if (canvas) canvas.style.cursor = (!running && !gameOver) || gameOver ? 'pointer' : 'default';

    if (current && running) {
      // Ghost
      const gy = ghostRow();
      for (let r = 0; r < current.shape.length; r++) {
        for (let c = 0; c < current.shape[r].length; c++) {
          if (!current.shape[r][c]) continue;
          const py = gy + r;
          if (py < 0) continue;
          ctx.globalAlpha = 0.38;
          ctx.fillStyle = current.color;
          ctx.fillRect((current.x + c) * CELL + 1, py * CELL + 1, CELL - 2, CELL - 2);
          ctx.strokeStyle = current.color;
          ctx.lineWidth = 1.5;
          ctx.strokeRect((current.x + c) * CELL + 1, py * CELL + 1, CELL - 2, CELL - 2);
          ctx.globalAlpha = 1;
        }
      }
      // Piece
      for (let r = 0; r < current.shape.length; r++)
        for (let c = 0; c < current.shape[r].length; c++)
          if (current.shape[r][c] && current.y + r >= 0)
            drawCell(ctx, current.x + c, current.y + r, current.color);
    }

    if (!running && !gameOver) {
      ctx.fillStyle = 'rgba(13,17,23,0.75)';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.textAlign = 'center';
      const max = WIDTH - 28;
      // The well is 300px wide. A single start line used to run off both edges.
      const write = (text, y, font, color, gap) => {
        ctx.font = font;
        ctx.fillStyle = color;
        const words = text.split(' ');
        const lines = [];
        let line = '';
        for (const word of words) {
          const next = line ? line + ' ' + word : word;
          if (line && ctx.measureText(next).width > max) {
            lines.push(line);
            line = word;
          } else {
            line = next;
          }
        }
        if (line) lines.push(line);
        for (const row of lines) {
          ctx.fillText(row, WIDTH / 2, y);
          y += gap;
        }
        return y;
      };
      const compact = canvas.getBoundingClientRect().width < 240 || coarsePointer();
      if (canvas) canvas.style.cursor = 'pointer';
      if (compact) {
        write('Tap to start', HEIGHT / 2 - 4, 'bold 28px Inter, sans-serif', '#F4EFE4', 32);
      } else if (laptopHud()) {
        write('Click, or press R or Space to start', HEIGHT / 2 - 8, 'bold 18px Inter, sans-serif', '#F4EFE4', 22);
      } else {
        let y = write('Click, or press R or Space to start', HEIGHT / 2 - 8, 'bold 18px Inter, sans-serif', '#F4EFE4', 22);
        y = write('A D or arrows move. W, Up, or X rotates.', y + 6, '13px Inter, sans-serif', '#D5DEEA', 18);
        write('Space hard-drops. C holds. Esc pauses.', y, '13px Inter, sans-serif', '#D5DEEA', 18);
      }
      ctx.textAlign = 'left';
    }
  }

  function drawPreview(c, piece, region) {
    if (!c) return;
    const full = !region;
    const W = full ? c.canvas.width : region.w;
    const H = full ? c.canvas.height : region.h;
    const ox = full ? 0 : region.x, oy = full ? 0 : region.y;
    if (full) {
      c.fillStyle = '#0d1117';
      c.fillRect(0, 0, W, H);
    }
    if (!piece) return;

    const shape = piece.shape;
    let minR = shape.length, maxR = 0, minC = shape[0].length, maxC = 0;
    for (let r = 0; r < shape.length; r++)
      for (let col = 0; col < shape[r].length; col++)
        if (shape[r][col]) {
          minR = Math.min(minR, r); maxR = Math.max(maxR, r);
          minC = Math.min(minC, col); maxC = Math.max(maxC, col);
        }
    const bR = maxR - minR + 1, bC = maxC - minC + 1;
    const cell = Math.min(Math.floor((W - 16) / bC), Math.floor((H - 16) / bR), 28);
    const sx = ox + Math.floor((W - bC * cell) / 2);
    const sy = oy + Math.floor((H - bR * cell) / 2);

    for (let r = minR; r <= maxR; r++) {
      for (let col = minC; col <= maxC; col++) {
        if (!shape[r][col]) continue;
        const px = sx + (col - minC) * cell;
        const py = sy + (r   - minR) * cell;
        c.fillStyle = piece.color;
        c.shadowColor = piece.color;
        c.shadowBlur = 6;
        c.fillRect(px + 1, py + 1, cell - 2, cell - 2);
        c.fillStyle = 'rgba(255,255,255,0.18)';
        c.shadowBlur = 0;
        c.fillRect(px + 1, py + 1, cell - 2, 3);
        c.fillRect(px + 1, py + 1, 3, cell - 2);
      }
    }
    c.shadowBlur = 0;
  }

  function updateInfo() {
    const el = id => document.getElementById(id);
    const s = el('tetris-score'), lv = el('tetris-level'), li = el('tetris-lines'), h = el('tetris-high');
    if (s)  s.textContent  = score        || 0;
    if (lv) lv.textContent = level        || 1;
    if (li) li.textContent = linesCleared || 0;
    if (h)  h.textContent  = highScore;
    fitHudValue(s); fitHudValue(lv); fitHudValue(li); fitHudValue(h);
  }

  function destroy() {
    clearInterval(gameLoop);
    clearTimeout(clearTimer);
    cancelLock();
    dailyRun = false;
    if (typeof Daily !== 'undefined') Daily.disarm('tetris');
    stopSparks();
    clearingRows = null;
    // Shell re-inits a view only once and won't redraw on return — paint the
    // idle start screen now so returning doesn't show a frozen frame.
    running = false; gameOver = false; paused = false;
    syncPauseBtn();
    const ov = document.getElementById('tetris-overlay'); if (ov) ov.style.display = 'none';
    draw();
  }

  return {
    init, start, destroy, togglePause,
    rules: { cols: COLS, rows: ROWS, pieces: PIECES, rotate: rotateMat, blocked, linePoints, softDropAward, dropMs },
  };
})();
