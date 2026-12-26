/* ============================================
   DROP FOUR — Connect Four vs a minimax AI
   Alpha-beta pruning, centre-ordered search,
   three difficulties, drop animation + win line.
   ============================================ */

const ConnectFourGame = (() => {
  const COLS = 7, ROWS = 6, CELL = 62;
  const W = COLS * CELL, H = ROWS * CELL;
  const PLAYER = 1, AI = 2;
  const DEPTHS = { easy: 2, medium: 4, hard: 6 };

  let canvas, ctx;
  let board;              // ROWS×COLS: 0 empty, 1 player, 2 ai
  let turn, state;        // state: 'playing' | 'won' | 'lost' | 'draw'
  let difficulty = 'medium';
  let mode = 'ai';        // 'ai' vs the computer, or '2p' local hotseat
  let streak = 0, bestStreak = 0;
  let winLine = null;     // [[r,c],...] for the highlight
  let hoverCol = 3;
  let anim = null;        // falling-disc animation
  let confetti = [];
  let flash = 0;
  let rafId = null;
  let aiThinking = false;
  let thinkTimer = null;   // pending AI think delay, owned by the board that armed it

  const sfx = Utils.sfx;
  const viewActive = () => {
    const v = document.getElementById('view-connect4');
    return v && v.classList.contains('active');
  };

  function init() {
    canvas = document.getElementById('c4-canvas');
    if (!canvas) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    difficulty = localStorage.getItem('c4-diff') || 'medium';
    if (!DEPTHS[difficulty]) difficulty = 'medium';
    mode = localStorage.getItem('c4-mode') === '2p' ? '2p' : 'ai';
    bestStreak = Utils.highScore.load('connect4-streak');

    canvas.addEventListener('mousemove', e => { hoverCol = colAt(e.clientX); });
    canvas.addEventListener('mouseleave', () => { hoverCol = 3; });
    // A phone fires pointerdown and a click for one tap. Both used to
    // call drop(), so one finger could place two discs. The second
    // event inside the echo window is ignored.
    canvas.addEventListener('pointerdown', e => fromPointer(e.clientX, Date.now()));
    canvas.addEventListener('click', e => fromPointer(e.clientX, Date.now()));
    document.addEventListener('keydown', Utils.whenViewActive('view-connect4', handleKey));

    newGame();
    startLoop();
    syncControls();
  }

  function newGame() {
    // The AI's think delay belongs to the board that armed it. New Game
    // (and the mode/difficulty buttons, which come through here) used to
    // leave the timer running: it fired against the fresh board and the AI
    // opened the game for you — or, if you had already dropped, replaced
    // the disc still falling and swallowed your move.
    clearTimeout(thinkTimer); thinkTimer = null;
    board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    turn = PLAYER; state = 'playing';
    winLine = null; anim = null; confetti = []; flash = 0; aiThinking = false;
    hoverCol = 3;
    updateHud();
  }

  function setDifficulty(d) {
    if (!DEPTHS[d]) return;
    difficulty = d;
    localStorage.setItem('c4-diff', d);
    newGame();
    syncControls();
  }

  function setMode(m) {
    mode = m === '2p' ? '2p' : 'ai';
    localStorage.setItem('c4-mode', mode);
    newGame();
    syncControls();
  }

  // True when this event is the click (or second pointer) that followed
  // a drop we already took. A negative gap is a clock glitch, not an echo.
  function echoedTap(lastAt, now) {
    if (!Number.isFinite(lastAt) || !Number.isFinite(now)) return false;
    const gap = now - lastAt;
    return gap >= 0 && gap < 400;
  }

  let lastDropAt = -Infinity;

  function fromPointer(clientX, now) {
    if (echoedTap(lastDropAt, now)) return;
    lastDropAt = now;
    // The finished board used to swallow the click. Space and R already
    // deal a new game; the board you have been aiming at should too.
    // lastDropAt stays set so the click that follows pointerdown does not
    // also drop a disc into the fresh board.
    if (state !== 'playing') { newGame(); return; }
    drop(colAt(clientX));
  }

  function colAt(clientX) {
    const rect = canvas.getBoundingClientRect();
    const c = Math.floor((clientX - rect.left) * (W / rect.width) / CELL);
    return c >= 0 && c < COLS ? c : -1;
  }

  // ---- board helpers (operate on a passed board so the AI can search) ----
  function dropRow(b, col) {
    for (let r = ROWS - 1; r >= 0; r--) if (b[r][col] === 0) return r;
    return -1;
  }

  function winnerFrom(b, r, c) {
    const who = b[r][c];
    if (!who) return null;
    const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (const [dr, dc] of dirs) {
      const line = [[r, c]];
      for (let s = 1; s < 4; s++) { const nr = r + dr * s, nc = c + dc * s; if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || b[nr][nc] !== who) break; line.push([nr, nc]); }
      for (let s = 1; s < 4; s++) { const nr = r - dr * s, nc = c - dc * s; if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || b[nr][nc] !== who) break; line.unshift([nr, nc]); }
      if (line.length >= 4) return line.slice(0, 4);
    }
    return null;
  }

  // Full-board winner scan (for minimax terminal checks).
  function anyWinner(b) {
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        if (b[r][c]) { const w = winnerFrom(b, r, c); if (w) return b[r][c]; }
    return null;
  }
  function isFull(b) { return b[0].every(v => v !== 0); }

  // Keyboard: 1-7 drop straight into a column, arrows move the same
  // highlight the mouse hover uses, Enter/Space drops there (or restarts
  // once the game has ended — same convention as every other arcade game).
  function handleKey(e) {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); newGame(); return; }
    if (state !== 'playing') {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); newGame(); }
      return;
    }
    if (/^[1-7]$/.test(e.key)) { e.preventDefault(); drop(+e.key - 1); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'a' || e.key === 'A' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      const base = hoverCol >= 0 ? hoverCol : 3;
      const left = e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A';
      hoverCol = Math.max(0, Math.min(COLS - 1, base + (left ? -1 : 1)));
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); drop(hoverCol >= 0 ? hoverCol : 3); }
  }

  // ---- player / turn flow ----
  function drop(col) {
    if (state !== 'playing' || anim || aiThinking || col < 0) return;
    // In 2-player hotseat both turns are human; vs AI only the red turn is.
    if (mode === 'ai' && turn !== PLAYER) return;
    const r = dropRow(board, col);
    if (r < 0) return;
    const who = turn;
    startDrop(col, r, who, () => afterMove(r, col, who));
  }

  function startDrop(col, targetRow, who, done) {
    sfx('move');
    anim = { col, targetRow, who, y: -CELL * 0.5, vy: 0, done };
  }

  function afterMove(r, c, who) {
    board[r][c] = who;
    const line = winnerFrom(board, r, c);
    if (line) { endGame(who === PLAYER ? 'won' : 'lost', line); return; }
    if (isFull(board)) { endGame('draw', null); return; }
    turn = who === PLAYER ? AI : PLAYER;
    updateHud();
    if (mode === 'ai' && turn === AI) {
      aiThinking = true;
      // brief think delay so it doesn't feel instant
      thinkTimer = setTimeout(aiMove, 260);
    }
  }

  function aiMove() {
    thinkTimer = null;
    // Only ever play the position this timer was armed for: still an AI
    // game, still the AI's turn, nothing else already falling.
    if (state !== 'playing' || mode !== 'ai' || turn !== AI || anim) { aiThinking = false; return; }
    const col = bestMove(board, DEPTHS[difficulty]);
    aiThinking = false;
    const r = dropRow(board, col);
    if (r < 0) { // board somehow full
      if (isFull(board)) endGame('draw', null);
      return;
    }
    startDrop(col, r, AI, () => afterMove(r, col, AI));
  }

  function endGame(result, line) {
    state = result; winLine = line;
    if (result === 'won') {
      // Streak only tracks wins against the AI.
      if (mode === 'ai') { streak++; bestStreak = Utils.highScore.save('connect4-streak', streak, bestStreak); }
      sfx('bonus'); burstConfetti();
    } else if (result === 'lost') {
      if (mode === 'ai') { streak = 0; flash = 30; if (window.Effects) Effects.shakeCanvas(canvas, 7, 320); }
      else burstConfetti();       // 2P: yellow winning is still a win worth celebrating
      sfx(mode === 'ai' ? 'die' : 'bonus');
    } else {
      sfx('rotate');
    }
    updateHud();
  }

  // ---- minimax with alpha-beta, centre-ordered ----
  const COL_ORDER = [3, 2, 4, 1, 5, 0, 6];

  function bestMove(b, depth) {
    let best = -Infinity, bestCol = COL_ORDER.find(c => dropRow(b, c) >= 0);
    let alpha = -Infinity;
    for (const c of COL_ORDER) {
      const r = dropRow(b, c);
      if (r < 0) continue;
      b[r][c] = AI;
      const score = minimax(b, depth - 1, false, alpha, Infinity);
      b[r][c] = 0;
      if (score > best) { best = score; bestCol = c; }
      alpha = Math.max(alpha, best);
    }
    return bestCol;
  }

  function minimax(b, depth, maximizing, alpha, beta) {
    const win = anyWinner(b);
    if (win === AI) return 100000 + depth;
    if (win === PLAYER) return -100000 - depth;
    if (isFull(b) || depth === 0) return heuristic(b);

    if (maximizing) {
      let val = -Infinity;
      for (const c of COL_ORDER) {
        const r = dropRow(b, c); if (r < 0) continue;
        b[r][c] = AI;
        val = Math.max(val, minimax(b, depth - 1, false, alpha, beta));
        b[r][c] = 0;
        alpha = Math.max(alpha, val);
        if (alpha >= beta) break;
      }
      return val;
    } else {
      let val = Infinity;
      for (const c of COL_ORDER) {
        const r = dropRow(b, c); if (r < 0) continue;
        b[r][c] = PLAYER;
        val = Math.min(val, minimax(b, depth - 1, true, alpha, beta));
        b[r][c] = 0;
        beta = Math.min(beta, val);
        if (alpha >= beta) break;
      }
      return val;
    }
  }

  // Score one window of four cells without allocating the window.
  function windowScore(w0, w1, w2, w3) {
    let ai = 0, pl = 0, empty = 0;
    if (w0 === AI) ai++; else if (w0 === PLAYER) pl++; else if (w0 === 0) empty++;
    if (w1 === AI) ai++; else if (w1 === PLAYER) pl++; else if (w1 === 0) empty++;
    if (w2 === AI) ai++; else if (w2 === PLAYER) pl++; else if (w2 === 0) empty++;
    if (w3 === AI) ai++; else if (w3 === PLAYER) pl++; else if (w3 === 0) empty++;
    if (ai > 0 && pl > 0) return 0;
    let score = 0;
    if (ai === 3 && empty === 1) score += 50;
    else if (ai === 2 && empty === 2) score += 8;
    if (pl === 3 && empty === 1) score -= 55;
    else if (pl === 2 && empty === 2) score -= 6;
    return score;
  }

  // Window-based heuristic: score every 4-length window on the board.
  // The search calls this at every node, so the windows are read in place
  // instead of being copied into a fresh array first.
  function heuristic(b) {
    let score = 0;
    for (let r = 0; r < ROWS; r++) if (b[r][3] === AI) score += 3;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (c + 3 < COLS) score += windowScore(b[r][c], b[r][c + 1], b[r][c + 2], b[r][c + 3]);
        if (r + 3 < ROWS) score += windowScore(b[r][c], b[r + 1][c], b[r + 2][c], b[r + 3][c]);
        if (r + 3 < ROWS && c + 3 < COLS) score += windowScore(b[r][c], b[r + 1][c + 1], b[r + 2][c + 2], b[r + 3][c + 3]);
        if (r + 3 < ROWS && c - 3 >= 0) score += windowScore(b[r][c], b[r + 1][c - 1], b[r + 2][c - 2], b[r + 3][c - 3]);
      }
    }
    return score;
  }

  function burstConfetti() {
    const colors = ['#3FB950', '#58A6FF', '#F7C948', '#F778BA', '#e63946'];
    for (let i = 0; i < 100; i++) confetti.push({
      x: Math.random() * W, y: -10 - Math.random() * 40,
      vx: (Math.random() - 0.5) * 2.4, vy: 1 + Math.random() * 3,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
      color: colors[Math.floor(Math.random() * colors.length)], life: 100 + Math.random() * 60,
    });
  }

  // ---- loop + draw ----
  function startLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    const frame = () => {
      rafId = requestAnimationFrame(frame);
      if (!viewActive()) return;
      // disc fall physics
      if (anim) {
        anim.vy += 2.4; anim.y += anim.vy;
        const targetY = anim.targetRow * CELL;
        if (anim.y >= targetY) {
          anim.y = targetY;
          const done = anim.done; anim = null;
          sfx('lock');
          done();
        }
      }
      if (flash > 0) flash -= 1;
      for (let i = confetti.length - 1; i >= 0; i--) {
        const p = confetti[i];
        p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.rot += p.vr; p.life -= 1;
        if (p.life <= 0 || p.y > H + 20) confetti.splice(i, 1);
      }
      draw();
    };
    rafId = requestAnimationFrame(frame);
  }

  function discColor(who) { return who === PLAYER ? '#e63946' : '#f7c948'; }

  function draw() {
    // background board (blue) with circular holes punched via composite
    ctx.clearRect(0, 0, W, H);

    // hover ghost + column highlight (only on player's turn)
    if (state === 'playing' && turn === PLAYER && !anim && !aiThinking && hoverCol >= 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(hoverCol * CELL, 0, CELL, H);
    }

    // falling disc (drawn behind the board mask so it appears to slot in)
    if (anim) {
      ctx.fillStyle = discColor(anim.who);
      ctx.beginPath();
      ctx.arc(anim.col * CELL + CELL / 2, anim.y + CELL / 2, CELL * 0.38, 0, Math.PI * 2);
      ctx.fill();
    }

    // the blue board with holes: draw board rects, punch holes showing discs/empty
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = c * CELL, y = r * CELL;
        ctx.fillStyle = '#1c3a6e';
        ctx.fillRect(x, y, CELL, CELL);
        const v = board[r][c];
        ctx.beginPath();
        ctx.arc(x + CELL / 2, y + CELL / 2, CELL * 0.40, 0, Math.PI * 2);
        if (v === 0) { ctx.fillStyle = '#0d1117'; }
        else { ctx.fillStyle = discColor(v); }
        ctx.fill();
        if (v !== 0) { // subtle highlight
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.beginPath(); ctx.arc(x + CELL / 2 - CELL * 0.1, y + CELL / 2 - CELL * 0.1, CELL * 0.12, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    if (state === 'playing' && turn === PLAYER && !anim && !aiThinking && hoverCol >= 0 && dropRow(board, hoverCol) >= 0) {
      ctx.fillStyle = discColor(mode === '2p' ? turn : PLAYER);
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(hoverCol * CELL + CELL / 2, CELL / 2, CELL * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // win line highlight
    if (winLine) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.shadowColor = '#fff'; ctx.shadowBlur = 12;
      ctx.beginPath();
      const a = winLine[0], b = winLine[winLine.length - 1];
      ctx.moveTo(a[1] * CELL + CELL / 2, a[0] * CELL + CELL / 2);
      ctx.lineTo(b[1] * CELL + CELL / 2, b[0] * CELL + CELL / 2);
      ctx.stroke(); ctx.shadowBlur = 0;
    }

    // confetti
    for (const p of confetti) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color; ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 40));
      ctx.fillRect(-3, -2, 6, 4); ctx.restore();
    }
    ctx.globalAlpha = 1;

    if (flash > 0) { ctx.fillStyle = 'rgba(230,57,70,' + (flash / 30 * 0.2) + ')'; ctx.fillRect(0, 0, W, H); }

    if (state !== 'playing') {
      ctx.fillStyle = 'rgba(13,17,23,0.55)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#E6EDF3'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 30px JetBrains Mono, monospace';
      const msg = state === 'draw' ? '🤝 DRAW'
        : mode === '2p'
          ? (state === 'won' ? '🔴 RED WINS!' : '🟡 YELLOW WINS!')
          : (state === 'won' ? '🎉 YOU WIN!' : '🤖 AI WINS');
      ctx.fillText(msg, W / 2, H / 2 - 10);
      ctx.font = '13px Inter, sans-serif'; ctx.fillStyle = '#7D8590';
      ctx.fillText('Press R or Space, or click, to play again', W / 2, H / 2 + 18);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }
  }

  function updateHud() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('c4-streak', streak);
    set('c4-best', bestStreak);
    const turnEl = document.getElementById('c4-turn');
    if (turnEl) {
      if (state === 'playing') {
        turnEl.textContent = mode === '2p'
          ? (turn === PLAYER ? "Red's move" : "Yellow's move")
          : (turn === PLAYER ? 'Your move (red)' : 'AI thinking…');
      } else if (state === 'draw') {
        turnEl.textContent = 'Draw';
      } else if (mode === '2p') {
        turnEl.textContent = state === 'won' ? 'Red won!' : 'Yellow won!';
      } else {
        turnEl.textContent = state === 'won' ? 'You won!' : 'AI won';
      }
    }
    // Streak line is AI-only; hint it in 2P.
    const streakWrap = document.getElementById('c4-streak-wrap');
    if (streakWrap) streakWrap.style.opacity = mode === 'ai' ? '1' : '0.35';
    const next = document.getElementById('c4-next');
    if (next) {
      if (state !== 'playing') next.textContent = 'Click the board or Space for a new game';
      else if (aiThinking || (mode === 'ai' && turn !== PLAYER)) next.textContent = 'AI is thinking';
      else if (mode === '2p') next.textContent = turn === PLAYER ? 'Red: click a column or press Space' : 'Yellow: click a column or press Space';
      else next.textContent = 'Click a column or press Space';
    }
  }

  function syncControls() {
    document.querySelectorAll('.c4-diff-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.diff === difficulty);
      btn.classList.remove('primary');
    });
    document.querySelectorAll('.c4-mode-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
      btn.classList.remove('primary');
    });
    // Difficulty only matters vs the AI — dim it in hotseat.
    document.querySelectorAll('.c4-diff-btn').forEach(btn => { btn.style.opacity = mode === '2p' ? '0.4' : '1'; });
    updateHud();
  }

  function destroy() {
    // Loop persists (init once) and no-ops while hidden. The think
    // delay does not: leaving mid-thought used to let it fire on the
    // hidden board and play the AI's move while another view was up.
    clearTimeout(thinkTimer); thinkTimer = null; aiThinking = false;
    confetti = []; flash = 0;
  }

  return {
    init, newGame, setDifficulty, setMode, destroy,
    rules: { cols: COLS, rows: ROWS, player: PLAYER, ai: AI, dropRow, winnerFrom, anyWinner, isFull, bestMove, heuristic, echoedTap },
  };
})();
