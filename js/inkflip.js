/* Inkflip — a one-player reversi table.
   You play the dark discs. The house plays the light ones.
   Corners are worth taking. The journal of the best finish
   stays in this browser. No network, no key. */

const InkflipGame = (() => {
  const N = 8;
  const SIZE = 560;
  const CELL = SIZE / N;
  const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const ME = 1;
  const THEM = 2;

  let canvas, ctx, loop;
  let board, cursor, turn, paused, over, thinking, best, mine, theirs;
  let flips = [];
  let lastMove = null;
  let deny = null;
  let note = '';
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function init() {
    canvas = document.getElementById('inkflip-canvas');
    if (!canvas) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = SIZE * dpr;
    canvas.height = SIZE * dpr;
    canvas.style.width = '100%';
    canvas.style.maxWidth = SIZE + 'px';
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    best = Utils.highScore.load('inkflip-best');
    reset(false);
    updateInfo();
    canvas.addEventListener('pointerdown', onPointer);
    canvas.addEventListener('click', onClick);
    canvas.addEventListener('mousemove', e => aim(cellFromEvent(e)));
    canvas.addEventListener('mouseleave', () => draw());
    document.addEventListener('keydown', Utils.whenViewActive('view-inkflip', onKey));
    // The finished-table card covers the board, so a click on it never
    // reaches the canvas. The card has to deal the next table itself.
    const ov = document.getElementById('inkflip-overlay');
    if (ov && !ov.dataset.bound) {
      ov.dataset.bound = '1';
      ov.addEventListener('click', () => { if (over) restart(); });
    }
    loop = Utils.gameLoop(tick);
    loop.start();
    draw();
  }

  function emptyBoard() {
    const next = Array.from({ length: N }, () => Array(N).fill(0));
    next[3][3] = THEM;
    next[3][4] = ME;
    next[4][3] = ME;
    next[4][4] = THEM;
    return next;
  }

  function firstLegal(who) {
    const moves = legal(who);
    return moves.length ? { r: moves[0].r, c: moves[0].c } : { r: 2, c: 3 };
  }

  function reset(run) {
    board = emptyBoard();
    cursor = firstLegal(ME);
    turn = ME;
    paused = false;
    over = false;
    thinking = 0;
    flips = [];
    lastMove = null;
    deny = null;
    note = '';
    syncPause();
    tally();
    const ov = document.getElementById('inkflip-overlay');
    if (ov) ov.style.display = 'none';
    if (run) Utils.sfx('start');
  }

  function start() {
    reset(true);
    updateInfo();
    if (loop) loop.start();
    draw();
  }

  function resume() {
    if (loop) loop.start();
    draw();
  }

  function togglePause() {
    if (over) return;
    paused = !paused;
    syncPause();
    updateInfo();
    draw();
  }

  function restart() { start(); }

  function paintCta() {
    const startBtn = document.querySelector('#view-inkflip .game-controls button[onclick="InkflipGame.start()"]');
    const pauseBtn = document.getElementById('inkflip-pause');
    if (startBtn) startBtn.classList.toggle('primary', !!over);
    if (pauseBtn) pauseBtn.classList.toggle('primary', !!paused && !over);
  }

  function syncPause() {
    const btn = document.getElementById('inkflip-pause');
    if (btn) btn.textContent = paused ? 'Resume' : 'Pause';
    paintCta();
  }

  function onKey(e) {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { e.preventDefault(); togglePause(); return; }
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); if (!e.repeat) restart(); return; }
    if (over && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (!e.repeat) restart(); return; }
    if (paused || over || turn !== ME || flips.length) return;
    const key = e.key.toLowerCase();
    if (e.key === 'ArrowUp' || key === 'w') { cursor.r = (cursor.r + N - 1) % N; e.preventDefault(); }
    else if (e.key === 'ArrowDown' || key === 's') { cursor.r = (cursor.r + 1) % N; e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || key === 'a') { cursor.c = (cursor.c + N - 1) % N; e.preventDefault(); }
    else if (e.key === 'ArrowRight' || key === 'd') { cursor.c = (cursor.c + 1) % N; e.preventDefault(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); place(cursor.r, cursor.c); }
    updateInfo();
    draw();
  }

  function cellFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    const x = (e.clientX - r.left) / r.width * SIZE;
    const y = (e.clientY - r.top) / r.height * SIZE;
    const c = Math.floor(x / CELL);
    const row = Math.floor(y / CELL);
    if (row < 0 || c < 0 || row >= N || c >= N) return null;
    return { r: row, c };
  }

  function aim(cell) {
    if (!cell || paused || over) return;
    if (cursor.r === cell.r && cursor.c === cell.c) return;
    cursor = cell;
    updateInfo();
    draw();
  }

  function onPointer(e) {
    const cell = cellFromEvent(e);
    if (!cell) return;
    cursor = cell;
    const mouse = !e.pointerType || e.pointerType === 'mouse';
    if (mouse) { updateInfo(); draw(); return; }
    place(cell.r, cell.c);
  }

  function onClick(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const cell = cellFromEvent(e);
    if (!cell) return;
    cursor = cell;
    place(cell.r, cell.c);
  }

  function captured(grid, row, col, who) {
    if (grid[row][col] !== 0) return [];
    const foe = who === ME ? THEM : ME;
    const out = [];
    for (const [dr, dc] of DIRS) {
      const line = [];
      let r = row + dr;
      let c = col + dc;
      while (r >= 0 && c >= 0 && r < N && c < N && grid[r][c] === foe) {
        line.push([r, c]);
        r += dr;
        c += dc;
      }
      if (line.length && r >= 0 && c >= 0 && r < N && c < N && grid[r][c] === who) out.push(...line);
    }
    return out;
  }

  function legal(who) {
    const moves = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const got = captured(board, r, c, who);
        if (got.length) moves.push({ r, c, n: got.length, cells: got });
      }
    }
    return moves;
  }

  function place(row, col) {
    if (paused || over || turn !== ME || flips.length) return;
    const cells = captured(board, row, col, ME);
    if (!cells.length) {
      deny = { r: row, c: col, t: 0 };
      note = 'That square does not flip a disc';
      Utils.sfx('move');
      updateInfo();
      draw();
      return;
    }
    board[row][col] = ME;
    lastMove = { r: row, c: col, who: ME };
    deny = null;
    note = '';
    beginFlip(cells, THEM);
    Utils.sfx('lock');
    afterMove(ME);
  }

  function houseMove() {
    const moves = legal(THEM);
    if (!moves.length) { passOrEnd(); return; }
    let bestMove = moves[0];
    let score = -999;
    for (const move of moves) {
      let s = move.n;
      const corner = (move.r === 0 || move.r === 7) && (move.c === 0 || move.c === 7);
      const beside = (move.r <= 1 || move.r >= 6) && (move.c <= 1 || move.c >= 6);
      if (corner) s += 40;
      else if (beside) s -= 12;
      if (s > score) { score = s; bestMove = move; }
    }
    board[bestMove.r][bestMove.c] = THEM;
    lastMove = { r: bestMove.r, c: bestMove.c, who: THEM };
    beginFlip(bestMove.cells, ME);
    Utils.sfx('bounce');
    afterMove(THEM);
  }

  function beginFlip(cells, from) {
    const to = from === ME ? THEM : ME;
    for (const [r, c] of cells) board[r][c] = to;
    flips = reduce() ? [] : cells.map(([r, c]) => ({ r, c, from, to, t: 0 }));
    tally();
  }

  function afterMove(who) {
    tally();
    const next = who === ME ? THEM : ME;
    if (legal(next).length) {
      turn = next;
      if (next === ME) cursor = firstLegal(ME);
      if (next === THEM && !flips.length) thinking = 18;
    } else if (legal(who).length) {
      turn = who;
      note = who === ME ? 'House has no square — your turn again' : 'No square flips — House plays again';
      if (who === ME) cursor = firstLegal(ME);
      if (who === THEM && !flips.length) thinking = 18;
    } else finish();
    updateInfo();
    draw();
  }

  function passOrEnd() {
    if (legal(ME).length) {
      turn = ME;
      note = 'House passed — your turn';
      cursor = firstLegal(ME);
      updateInfo();
      draw();
    } else finish();
  }

  function tally() {
    mine = 0;
    theirs = 0;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (board[r][c] === ME) mine++;
        else if (board[r][c] === THEM) theirs++;
      }
    }
  }

  function finish() {
    over = true;
    turn = 0;
    tally();
    if (mine > best) best = Utils.highScore.save('inkflip-best', mine, best);
    Utils.sfx(mine > theirs ? 'clear' : 'over');
    Utils.showGameOver('inkflip-overlay', {
      lines: [
        mine > theirs ? 'The dark holds the board.' : mine < theirs ? 'The light keeps the board.' : 'The board is split.',
        mine + ' dark · ' + theirs + ' light',
        'Best finish: ' + best,
      ],
      hint: 'Click the card, or press R, Enter, or Space',
    });
    updateInfo();
  }

  function tick() {
    if (deny) {
      deny.t += 0.14;
      if (deny.t >= 1) deny = null;
    }
    if (flips.length) {
      let live = false;
      for (const disc of flips) {
        disc.t += 0.12;
        if (disc.t < 1) live = true;
      }
      if (!live) {
        flips = [];
        if (turn === THEM && !over && !paused) thinking = 14;
        updateInfo();
      }
      draw();
      return;
    }
    if (paused || over) { draw(); return; }
    if (turn === THEM && thinking > 0) {
      thinking -= 1;
      if (thinking <= 0) houseMove();
    }
    draw();
  }

  function paintNext() {
    const next = document.getElementById('inkflip-next');
    paintCta();
    if (!next) return;
    if (over) next.textContent = 'Click the card or press R for a new table';
    else if (paused) next.textContent = 'Esc or P resumes';
    else if (flips.length) next.textContent = 'Discs are flipping';
    else if (turn === THEM) next.textContent = 'House is thinking';
    else if (note) next.textContent = note;
    else {
      const n = captured(board, cursor.r, cursor.c, ME).length;
      next.textContent = n
        ? ('Flip ' + n + (n === 1 ? ' disc' : ' discs') + ' — click, Enter, or Space')
        : 'Place a dark disc on a gold square';
    }
  }

  function updateInfo() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('inkflip-you', mine || 0);
    set('inkflip-them', theirs || 0);
    set('inkflip-best', best || 0);
    set('inkflip-turn', over ? 'Done' : paused ? 'Paused' : turn === ME ? 'You' : 'House');
    paintNext();
  }

  function draw() {
    if (!ctx) return;
    ctx.fillStyle = '#10140f';
    ctx.fillRect(0, 0, SIZE, SIZE);
    const myTurn = !over && !paused && turn === ME && !flips.length;
    const moves = myTurn ? legal(ME) : [];
    const preview = myTurn ? captured(board, cursor.r, cursor.c, ME) : [];
    const previewSet = new Set(preview.map(([r, c]) => r + ',' + c));
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const x = c * CELL;
        const y = r * CELL;
        const legalHere = moves.some(m => m.r === r && m.c === c);
        const hover = myTurn && cursor.r === r && cursor.c === c;
        ctx.fillStyle = hover
          ? (legalHere ? '#24543a' : '#1c3328')
          : ((r + c) % 2 ? '#1a3a2a' : '#163226');
        ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
        if (legalHere) {
          ctx.fillStyle = hover ? 'rgba(242,193,78,0.95)' : 'rgba(227,179,65,0.72)';
          ctx.beginPath();
          ctx.arc(x + CELL / 2, y + CELL / 2, hover ? 8 : 7, 0, Math.PI * 2);
          ctx.fill();
        }
        if (previewSet.has(r + ',' + c)) {
          ctx.strokeStyle = 'rgba(242,193,78,0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x + CELL / 2, y + CELL / 2, CELL * 0.38, 0, Math.PI * 2);
          ctx.stroke();
        }
        const flipping = flips.find(d => d.r === r && d.c === c);
        const disc = flipping ? (flipping.t < 0.5 ? flipping.from : flipping.to) : board[r][c];
        if (disc) {
          const who = disc;
          const squash = flipping ? Math.abs(Math.cos(flipping.t * Math.PI)) : 1;
          ctx.save();
          ctx.translate(x + CELL / 2, y + CELL / 2);
          ctx.scale(1, Math.max(0.08, squash));
          ctx.beginPath();
          ctx.arc(0, 0, CELL * 0.34, 0, Math.PI * 2);
          ctx.fillStyle = who === ME ? '#14181f' : '#f4efe4';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = who === ME ? '#3a4454' : '#e3b341';
          ctx.stroke();
          ctx.restore();
        }
        if (lastMove && lastMove.r === r && lastMove.c === c) {
          ctx.fillStyle = lastMove.who === ME ? '#8b83ff' : '#e3b341';
          ctx.beginPath();
          ctx.arc(x + CELL - 12, y + 12, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        if (deny && deny.r === r && deny.c === c) {
          ctx.strokeStyle = 'rgba(248, 81, 73,' + Math.max(0.15, 1 - deny.t) + ')';
          ctx.lineWidth = 3;
          ctx.strokeRect(x + 5, y + 5, CELL - 10, CELL - 10);
        }
      }
    }
    if (myTurn) {
      ctx.strokeStyle = '#e3b341';
      ctx.lineWidth = 3;
      ctx.strokeRect(cursor.c * CELL + 4, cursor.r * CELL + 4, CELL - 8, CELL - 8);
    }
    if (paused) {
      ctx.fillStyle = 'rgba(7,8,13,0.55)';
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.fillStyle = '#e6edf3';
      ctx.font = '600 28px Outfit, Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused', SIZE / 2, SIZE / 2 - 8);
      ctx.font = '16px Outfit, Inter, sans-serif';
      ctx.fillText('Esc or P to resume', SIZE / 2, SIZE / 2 + 24);
      ctx.textAlign = 'left';
    }
  }

  function destroy() {
    if (loop) loop.stop();
    paused = false;
    over = false;
    const ov = document.getElementById('inkflip-overlay');
    if (ov) ov.style.display = 'none';
    reset(false);
    updateInfo();
    draw();
  }

  return {
    init, start, resume, destroy, togglePause, restart,
    rules: { empty: emptyBoard, captured, me: ME, them: THEM, size: N },
  };
})();
