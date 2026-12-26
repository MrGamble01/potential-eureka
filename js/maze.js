/* ============================================
   MAZE RUNNER — playable maze + AI-solve demo
   Navigate the runner to the exit, grab the gems,
   beat the clock. "Watch AI Solve" keeps the old
   BFS/DFS/A* visualizer as a secondary mode.
   ============================================ */

const MazeGame = (() => {
  let CELL = 16;
  const COLS = 31;   // must be odd
  const ROWS = 21;   // must be odd
  let W = COLS * CELL, H = ROWS * CELL;

  let canvas, ctx;
  let cols = COLS, rows = ROWS;
  let grid;          // 2D array: 0=path, 1=wall
  let solving = false;
  let solveRun = 0;  // monotonic token — invalidates stale solve coroutines

  // --- game state ---
  let player, goal, gems, level, score, best, collected, scout;
  let scoutLevel = 'fair';
  // Wisp walks ahead on the open path and lights a small pocket in the
  // dark. The reach is a few cells, never the whole solve, and Wisp
  // does not pick up gems or step on the exit.
  const SCOUT = {
    quiet: { id: 'quiet', reach: 3, sight: 1.15 },
    fair: { id: 'fair', reach: 6, sight: 1.7 },
    sharp: { id: 'sharp', reach: 9, sight: 2.3 },
  };
  let elapsed, playing, won, fog, visionR;
  let golds = 0;   // P7: lifetime gold medals (beat par), persisted
  try { golds = Math.max(0, parseInt(localStorage.getItem('maze-golds') || '0', 10) || 0); } catch {}
  const viewActive = () => {
    const v = document.getElementById('view-maze');
    return v && v.classList.contains('active');
  };
  let bump = 0;      // brief red-flash timer when you walk into a wall
  let winFlash = 0;
  let sparks = [];
  let rafId = null;
  const held = {};

  const sfx = Utils.sfx;

  function init() {
    canvas = document.getElementById('maze-canvas');
    if (!canvas) return;
    const laptop = window.innerWidth >= 1100 && window.innerHeight >= 700;
    CELL = laptop ? 26 : 16;
    W = COLS * CELL;
    H = ROWS * CELL;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    best = Utils.highScore.load('maze-best');
    scoutLevel = loadScout();
    const scoutSel = document.getElementById('maze-scout');
    if (scoutSel) {
      scoutSel.value = scoutLevel;
      if (!scoutSel.dataset.bound) {
        scoutSel.dataset.bound = '1';
        scoutSel.addEventListener('change', () => setScout(scoutSel.value));
      }
    }

    document.addEventListener('keydown', Utils.whenViewActive('view-maze', onKey));
    bindSwipe();
    newGame();
    startLoop();
  }

  // ---- GENERATION (Recursive Backtracking) ----
  // rand() picks the next corridor. The same sequence carves the same maze.
  function carveMaze(rowCount, colCount, rand) {
    const carved = Array.from({ length: rowCount }, () => Array(colCount).fill(1));
    const stack = [];
    carved[1][1] = 0;
    stack.push([1, 1]);
    const dirs = [[0, 2], [2, 0], [0, -2], [-2, 0]];

    while (stack.length > 0) {
      const [r, c] = stack[stack.length - 1];
      const neighbors = [];
      for (const [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr > 0 && nr < rowCount - 1 && nc > 0 && nc < colCount - 1 && carved[nr][nc] === 1) {
          neighbors.push([nr, nc, r + dr / 2, c + dc / 2]);
        }
      }
      if (neighbors.length === 0) { stack.pop(); }
      else {
        const [nr, nc, wr, wc] = neighbors[Math.floor(rand() * neighbors.length)];
        carved[wr][wc] = 0;
        carved[nr][nc] = 0;
        stack.push([nr, nc]);
      }
    }
    carved[1][0] = 0;                          // entrance
    carved[rowCount - 2][colCount - 1] = 0;    // exit
    return carved;
  }

  function scoutCell(grid, from, gemList, goalCell, reach) {
    const stay = { r: from.r, c: from.c };
    if (!grid || !grid.length || !reach || reach < 1) return stay;
    const rowsN = grid.length;
    const colsN = grid[0].length;
    const key = (r, c) => r + ',' + c;
    const startKey = key(from.r, from.c);
    const gemsHere = new Set((gemList || []).map((g) => key(g.r, g.c)));
    const dist = new Map([[startKey, 0]]);
    const prev = new Map([[startKey, null]]);
    const queue = [stay];
    let found = null;
    while (queue.length) {
      const cur = queue.shift();
      const here = key(cur.r, cur.c);
      const steps = dist.get(here);
      const isStart = cur.r === from.r && cur.c === from.c;
      if (!isStart && (gemsHere.has(here) || (cur.r === goalCell.r && cur.c === goalCell.c))) {
        found = cur;
        break;
      }
      if (steps >= rowsN * colsN) continue;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let i = 0; i < dirs.length; i++) {
        const nr = cur.r + dirs[i][0];
        const nc = cur.c + dirs[i][1];
        if (nr < 0 || nc < 0 || nr >= rowsN || nc >= colsN) continue;
        if (grid[nr][nc] !== 0) continue;
        const nk = key(nr, nc);
        if (dist.has(nk)) continue;
        dist.set(nk, steps + 1);
        prev.set(nk, here);
        queue.push({ r: nr, c: nc });
      }
    }
    if (!found) return stay;
    const path = [];
    let cursor = key(found.r, found.c);
    while (cursor) {
      const parts = cursor.split(',');
      path.push({ r: Number(parts[0]), c: Number(parts[1]) });
      cursor = prev.get(cursor);
    }
    path.reverse();
    let step = Math.min(reach, path.length - 1);
    while (step > 0 && path[step].r === goalCell.r && path[step].c === goalCell.c) step -= 1;
    return path[step];
  }

  function loadScout() {
    try {
      const saved = localStorage.getItem('maze-scout');
      if (saved === 'quiet' || saved === 'fair' || saved === 'sharp') return saved;
    } catch (e) { /* private mode */ }
    return 'fair';
  }

  function setScout(levelId) {
    if (!SCOUT[levelId]) return;
    scoutLevel = levelId;
    try { localStorage.setItem('maze-scout', levelId); } catch (e) { /* private mode */ }
    const sel = document.getElementById('maze-scout');
    if (sel && sel.value !== levelId) sel.value = levelId;
    if (grid && player) placeScout();
    updateStatus();
    draw();
  }

  function placeScout() {
    const level = SCOUT[scoutLevel] || SCOUT.fair;
    scout = scoutCell(grid, player, gems, goal, level.reach);
  }

  function generateGrid() {
    grid = carveMaze(rows, cols, drand);
  }

  // Daily-challenge plumbing (SITE-3): maze layout + gem scatter draw from
  // the seeded daily stream, so everyone runs the same labyrinth sequence.
  // The run is endless — the daily best records the cumulative score at
  // every level clear. Sparks stay on Math.random.
  let dailyRun = false;
  // The clear used to schedule the next maze with a bare setTimeout.
  // New Game, or leaving the cabinet during that 900ms, let the build
  // land on a board the player was not looking at. `waiting` is the
  // armed pause. `held` is a clear that came due while the maze was
  // hidden; the next visible frame builds it.
  let advance = { waiting: false, held: false };
  let advanceTimer = null;

  function nextAdvance(state, event) {
    const waiting = !!(state && state.waiting);
    const held = !!(state && state.held);
    const visible = !!(state && state.visible);
    if (event === 'reset') return { waiting: false, held: false, build: false };
    if (event === 'arm') return { waiting: true, held: false, build: false };
    if (event === 'leave') return { waiting: false, held: waiting || held, build: false };
    if (event === 'fire') {
      if (!waiting) return { waiting: false, held: held, build: false };
      if (visible) return { waiting: false, held: false, build: true };
      return { waiting: false, held: true, build: false };
    }
    if (event === 'show') {
      if (!held) return { waiting: waiting, held: false, build: false };
      return { waiting: false, held: false, build: true };
    }
    return { waiting: waiting, held: held, build: false };
  }

  function clearAdvanceTimer() {
    if (advanceTimer != null) {
      clearTimeout(advanceTimer);
      advanceTimer = null;
    }
  }

  function applyAdvance(event) {
    const next = nextAdvance({
      waiting: advance.waiting,
      held: advance.held,
      visible: viewActive(),
    }, event);
    advance = { waiting: next.waiting, held: next.held };
    if (next.build) buildLevel();
  }

  function drand() { return (typeof Daily !== 'undefined') ? Daily.rand('maze') : Math.random(); }

  // Called by the "Generate New" / regenerate button — starts a fresh run.
  function generate() { newGame(); }

  function newGame() {
    clearAdvanceTimer();
    applyAdvance('reset');
    level = 1; score = 0;
    dailyRun = (typeof Daily !== 'undefined') && Daily.begin('maze');
    buildLevel();
    updateStatus();
  }

  function buildLevel() {
    cancelSolve();
    solving = false;
    generateGrid();
    player = { r: 1, c: 0 };
    goal = { r: rows - 2, c: cols - 1 };
    fog = level >= 3;
    visionR = Math.max(3.5, 7 - (level - 3) * 0.6);   // shrinks as levels climb

    // Scatter gems on open path cells, away from start/goal.
    gems = [];
    const open = [];
    for (let r = 0; r < rows; r++)
      for (let c = 1; c < cols - 1; c++)
        if (grid[r][c] === 0 && !(r === player.r && Math.abs(c - player.c) < 3)) open.push([r, c]);
    const nGems = Math.min(open.length, 4 + level);
    for (let i = 0; i < nGems && open.length; i++) {
      const idx = Math.floor(drand() * open.length);
      const [r, c] = open.splice(idx, 1)[0];
      gems.push({ r, c });
    }
    collected = 0;
    elapsed = 0;
    playing = true; won = false;
    bump = 0; winFlash = 0; sparks = [];
    placeScout();
  }

  // ---- INPUT ----
  function onKey(e) {
    const k = e.key.toLowerCase();
    const map = { arrowup: [-1, 0], w: [-1, 0], arrowdown: [1, 0], s: [1, 0],
                  arrowleft: [0, -1], a: [0, -1], arrowright: [0, 1], d: [0, 1] };
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (map[k]) { move(map[k][0], map[k][1]); e.preventDefault(); }
    else if (k === 'n' || k === 'r') { newGame(); e.preventDefault(); }
  }

  function move(dr, dc) {
    if (!playing || solving) return;
    const nr = player.r + dr, nc = player.c + dc;
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) return;
    if (grid[nr][nc] !== 0) { bump = 8; sfx('move'); return; }
    player.r = nr; player.c = nc;
    placeScout();

    // Gem?
    for (let i = gems.length - 1; i >= 0; i--) {
      if (gems[i].r === nr && gems[i].c === nc) {
        gems.splice(i, 1);
        collected++;
        score += 25;
        sfx('eat');
        spark(nc, nr, '#F7C948', 10);
        updateStatus();
      }
    }
    // Reached the exit?
    if (nr === goal.r && nc === goal.c) winLevel();
  }

  // P7: par time scales with the maze's cell count, so bigger labyrinths
  // get a fair clock. Beat par for gold (+200), 1.6× par for silver (+80).
  function parFor(rowCount, colCount) { return Math.round((rowCount * colCount) / 20) + 3; }
  function parSecs() { return parFor(rows, cols); }

  // A hidden tab delivers the whole absence as one frame. Billing it
  // turned a locked phone into a blown par. A slow frame, up to a
  // second, still counts. Same rule as Minefield's clock.
  function clockGap(dt) {
    if (!Number.isFinite(dt) || dt < 0 || dt > 1000) return 0;
    return dt;
  }

  function winLevel() {
    playing = false; won = true;
    const secs = elapsed / 1000;
    const timeBonus = Math.max(40, Math.round(600 - secs * 12));
    const gemBonus = collected * 25;
    const allGems = gems.length === 0 ? 150 : 0;   // clean sweep bonus
    const par = parSecs();
    let medal = '', medalPts = 0;
    if (secs <= par) {
      medal = '🥇 GOLD'; medalPts = 200;
      golds++;
      try { localStorage.setItem('maze-golds', String(golds)); } catch {}
    } else if (secs <= par * 1.6) {
      medal = '🥈 SILVER'; medalPts = 80;
    }
    score += timeBonus + gemBonus + level * 30 + allGems + medalPts;
    best = Utils.highScore.save('maze-best', score, best);
    sfx('bonus');
    Effects.shakeCanvas(canvas, 6, 300);
    winFlash = 40;
    spark(goal.c, goal.r, '#3FB950', 24);
    let clearMsg = '🎉 Level ' + level + ' cleared! +' + (timeBonus + gemBonus + level * 30 + allGems + medalPts);
    if (medal) clearMsg += ' &nbsp;·&nbsp; ' + medal + ' (' + secs.toFixed(1) + 's vs par ' + par + 's)';
    if (dailyRun && typeof Daily !== 'undefined') clearMsg += ' &nbsp;·&nbsp; ' + Daily.result('maze', score);
    updateStatus(clearMsg);
    level++;
    clearAdvanceTimer();
    applyAdvance('arm');
    advanceTimer = setTimeout(() => {
      advanceTimer = null;
      applyAdvance('fire');
    }, 900);
  }

  function spark(c, r, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 0.5 + Math.random() * 2.2;
      sparks.push({ x: c * CELL + CELL / 2, y: r * CELL + CELL / 2,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 18 + Math.random() * 14, color });
    }
  }

  function bindSwipe() {
    let sx = 0, sy = 0, active = false;
    canvas.addEventListener('touchstart', e => { active = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY; e.preventDefault(); }, { passive: false });
    canvas.addEventListener('touchmove', e => {
      if (!active) return;
      const dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
      if (Math.hypot(dx, dy) < 24) return;
      active = false;
      if (Math.abs(dx) > Math.abs(dy)) move(0, dx > 0 ? 1 : -1);
      else move(dy > 0 ? 1 : -1, 0);
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchend', () => { active = false; });
  }

  // ---- SOLVING (AI demo — secondary "Watch AI Solve" mode) ----
  async function solve(algorithm) {
    if (solving) return;
    playing = false;              // pause the runner while the AI demos
    solving = true;
    const myRun = ++solveRun;
    const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
    const parent = Array.from({ length: rows }, () => Array(cols).fill(null));
    const sr = 1, sc = 0, er = rows - 2, ec = cols - 1;
    let found = false;
    updateStatus('🤖 ' + algorithm.toUpperCase() + ' solving…');

    try {
      if (algorithm === 'bfs') found = await solveBFS(myRun, sr, sc, er, ec, visited, parent);
      else if (algorithm === 'dfs') found = await solveDFS(myRun, sr, sc, er, ec, visited, parent);
      else if (algorithm === 'astar') found = await solveAStar(myRun, sr, sc, er, ec, visited, parent);

      if (myRun !== solveRun) return;
      if (found) {
        const path = [];
        let cur = [er, ec];
        while (cur) { path.push(cur); cur = parent[cur[0]][cur[1]]; }
        path.reverse();
        await animateSolution(myRun, path, visited);
        if (myRun !== solveRun) return;
        updateStatus('🤖 ' + algorithm.toUpperCase() + ' path: ' + path.length + ' steps. Press N for a new game.');
      }
    } finally {
      // Only the live run cleans up. A cancelled run is already torn down
      // by cancelSolve() (which also re-arms `playing` so a mid-demo leave
      // doesn't freeze the runner the same way a finished demo used to).
      if (myRun === solveRun) {
        solving = false;
        playing = true;            // MAZE-1: resume once the demo is over
        solveVisited = null; solvePath = null;
      }
    }
  }

  // The solver draws through these shared buffers so the main render loop
  // (which owns the canvas) can paint them without a competing draw call.
  let solveVisited = null, solvePath = null;

  async function solveBFS(myRun, sr, sc, er, ec, visited, parent) {
    const queue = [[sr, sc]]; visited[sr][sc] = true;
    const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]]; let steps = 0;
    while (queue.length) {
      const [r, c] = queue.shift();
      if (r === er && c === ec) return true;
      for (const [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !visited[nr][nc] && grid[nr][nc] === 0) {
          visited[nr][nc] = true; parent[nr][nc] = [r, c]; queue.push([nr, nc]);
        }
      }
      if (++steps % 4 === 0) { solveVisited = visited; await delay(10); if (myRun !== solveRun) return false; }
    }
    return false;
  }

  async function solveDFS(myRun, sr, sc, er, ec, visited, parent) {
    const stack = [[sr, sc]]; visited[sr][sc] = true;
    const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]]; let steps = 0;
    while (stack.length) {
      const [r, c] = stack.pop();
      if (r === er && c === ec) return true;
      for (const [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !visited[nr][nc] && grid[nr][nc] === 0) {
          visited[nr][nc] = true; parent[nr][nc] = [r, c]; stack.push([nr, nc]);
        }
      }
      if (++steps % 3 === 0) { solveVisited = visited; await delay(10); if (myRun !== solveRun) return false; }
    }
    return false;
  }

  async function solveAStar(myRun, sr, sc, er, ec, visited, parent) {
    const heuristic = (r, c) => Math.abs(r - er) + Math.abs(c - ec);
    const gScore = Array.from({ length: rows }, () => Array(cols).fill(Infinity));
    gScore[sr][sc] = 0;
    const open = [{ r: sr, c: sc, f: heuristic(sr, sc) }]; visited[sr][sc] = true;
    const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]]; let steps = 0;
    while (open.length) {
      open.sort((a, b) => a.f - b.f);
      const { r, c } = open.shift();
      if (r === er && c === ec) return true;
      for (const [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] === 0) {
          const ng = gScore[r][c] + 1;
          if (ng < gScore[nr][nc]) {
            gScore[nr][nc] = ng; parent[nr][nc] = [r, c]; visited[nr][nc] = true;
            open.push({ r: nr, c: nc, f: ng + heuristic(nr, nc) });
          }
        }
      }
      if (++steps % 4 === 0) { solveVisited = visited; await delay(10); if (myRun !== solveRun) return false; }
    }
    return false;
  }

  async function animateSolution(myRun, path, visited) {
    for (let i = 0; i < path.length; i++) {
      solveVisited = visited; solvePath = path.slice(0, i + 1);
      await delay(15);
      if (myRun !== solveRun) return;
    }
  }

  const delay = Utils.delay;

  // ---- MAIN LOOP + DRAW ----
  function startLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    let last = performance.now();
    const frame = (now) => {
      const dt = now - last; last = now;
      rafId = requestAnimationFrame(frame);
      if (window.EurekaFocus && window.EurekaFocus.held()) return;
      // Loop lives for the page's lifetime (init runs once). Skip all work
      // while the maze view is hidden — and accumulate elapsed time only
      // while active, so leaving the view pauses the timer instead of
      // letting wall-clock run on in the background.
      if (!viewActive()) return;
      applyAdvance('show');
      if (playing && !solving) elapsed += clockGap(dt);
      if (bump > 0) bump -= 1;
      if (winFlash > 0) winFlash -= 1;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx; s.y += s.vy; s.vy += 0.04; s.life -= 1;
        if (s.life <= 0) sparks.splice(i, 1);
      }
      draw();
    };
    rafId = requestAnimationFrame(frame);
  }

  function draw() {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, W, H);

    const vis = solving ? solveVisited : null;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * CELL, y = r * CELL;
        if (grid[r][c] === 1) {
          ctx.fillStyle = bump > 0 ? 'rgba(248,81,73,0.16)' : 'rgba(255,255,255,0.08)';
          ctx.fillRect(x, y, CELL, CELL);
        } else if (vis && vis[r][c]) {
          ctx.fillStyle = 'rgba(88,166,255,0.22)';
          ctx.fillRect(x, y, CELL, CELL);
        }
      }
    }

    // AI solution path (demo mode)
    if (solving && solvePath) {
      for (const [r, c] of solvePath) {
        ctx.fillStyle = '#6C63FF'; ctx.shadowColor = '#6C63FF'; ctx.shadowBlur = 4;
        ctx.fillRect(c * CELL + 2, r * CELL + 2, CELL - 4, CELL - 4);
      }
      ctx.shadowBlur = 0;
    }

    // Gems
    for (const g of gems) {
      const cx = g.c * CELL + CELL / 2, cy = g.r * CELL + CELL / 2;
      ctx.fillStyle = '#F7C948'; ctx.shadowColor = '#F7C948'; ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 5); ctx.lineTo(cx + 5, cy); ctx.lineTo(cx, cy + 5); ctx.lineTo(cx - 5, cy);
      ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Goal
    ctx.fillStyle = '#F778BA'; ctx.shadowColor = '#F778BA'; ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(goal.c * CELL + CELL / 2, goal.r * CELL + CELL / 2, CELL / 2.6, 0, Math.PI * 2);
    ctx.fill(); ctx.shadowBlur = 0;

    // Player
    if (!solving) {
      ctx.fillStyle = '#3FB950'; ctx.shadowColor = '#3FB950'; ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(player.c * CELL + CELL / 2, player.r * CELL + CELL / 2, CELL / 2.4, 0, Math.PI * 2);
      ctx.fill(); ctx.shadowBlur = 0;
    }

    // Sparks
    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life / 24);
      ctx.fillStyle = s.color; ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;

    if (!solving && scout && (scout.r !== player.r || scout.c !== player.c)) {
      const cx = scout.c * CELL + CELL / 2;
      const cy = scout.r * CELL + CELL / 2;
      ctx.strokeStyle = '#7ee0ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#7ee0ff';
      ctx.beginPath();
      ctx.arc(cx, cy, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fog of war (higher levels). The runner's lamp, and a smaller
    // one around Wisp, are punched out of a dark sheet.
    if (fog && !solving) {
      ctx.save();
      ctx.fillStyle = 'rgba(13,17,23,0.97)';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'destination-out';
      punchLight(player.c, player.r, visionR);
      if (scout) punchLight(scout.c, scout.r, (SCOUT[scoutLevel] || SCOUT.fair).sight);
      ctx.restore();
    }

    // Win flash sweep
    if (winFlash > 0) {
      ctx.fillStyle = 'rgba(63,185,80,' + (winFlash / 40 * 0.25) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function punchLight(col, row, radius) {
    const cx = col * CELL + CELL / 2;
    const cy = row * CELL + CELL / 2;
    const outer = Math.max(CELL, radius * CELL);
    const grad = ctx.createRadialGradient(cx, cy, outer * 0.35, cx, cy, outer);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, outer, 0, Math.PI * 2);
    ctx.fill();
  }

  function fmtTime(ms) {
    const s = ms / 1000;
    return s.toFixed(1) + 's';
  }

  function updateStatus(msg) {
    const el = document.getElementById('maze-status');
    if (!el) return;
    if (msg) { el.innerHTML = msg; return; }
    el.innerHTML = '<b style="color:#3FB950">LV ' + level + '</b> &nbsp;·&nbsp; ' +
      'Score <b>' + score + '</b> &nbsp;·&nbsp; ' +
      'Best <b style="color:#F7C948">' + best + '</b> &nbsp;·&nbsp; ' +
      '💎 ' + collected + '/' + (collected + gems.length) +
      ' &nbsp;·&nbsp; ⏱ par ' + parSecs() + 's' +
      (golds > 0 ? ' &nbsp;·&nbsp; 🥇 ' + golds : '') +
      (fog ? ' &nbsp;·&nbsp; <span style="color:#F778BA">🔦 dark</span>' : '') +
      ' &nbsp;·&nbsp; <span style="color:#7ee0ff">Wisp</span>';
  }

  // The status bar shows live time via this cheap ticker so we don't rebuild
  // the whole string every frame.
  setInterval(() => {
    if (!playing || !viewActive()) return;
    const el = document.getElementById('maze-time');
    if (el) {
      el.textContent = fmtTime(elapsed);
      el.style.fontVariantNumeric = 'tabular-nums';
    }
  }, 100);

  function cancelSolve() {
    const wasSolving = solving;
    solving = false;
    solveRun++;
    solveVisited = null; solvePath = null;
    // MAZE-1: New Game and leaving the view abort the demo here.
    // destroy() leaves `playing` alone on purpose so a mid-run leave
    // resumes where you were — unless we were the ones who paused it.
    if (wasSolving) playing = true;
  }

  function destroy() {
    // Stop any AI-solve demo, but LEAVE the render loop + `playing` alone:
    // init() runs only once, so the loop must survive view switches (it
    // no-ops while hidden via viewActive()). The runner resumes right where
    // you left it when you come back.
    cancelSolve();
    clearAdvanceTimer();
    applyAdvance('leave');
    // A daily maze run DOES end on leaving the view — the next visit's
    // newGame() would re-seed from the top anyway, so a stale flag would lie.
    dailyRun = false;
    if (typeof Daily !== 'undefined') Daily.disarm('maze');
  }

  return {
    init, generate, newGame, solve, destroy, setScout,
    rules: { carve: carveMaze, parFor, cols: COLS, rows: ROWS, scoutCell, scout: SCOUT, clockGap, nextAdvance },
  };
})();
