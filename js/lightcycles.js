/* ============================================
   LIGHT CYCLES — Tron-style trail duel
   Solo vs an AI rider, or local 2-player on one
   keyboard. Every cell you cross becomes wall;
   last rider alive takes the round.
   ============================================ */

const LightCyclesGame = (() => {
  const GRID = 15;
  const COLS = 40;
  const ROWS = 27;
  const WIDTH = COLS * GRID;   // 600
  const HEIGHT = ROWS * GRID;  // 405

  const P1_COLOR = '#22d3ee';
  const P2_COLOR = '#F778BA';
  const P3_COLOR = '#F7C948';   // P5: optional third rider, always AI
  const TRAIL_COLORS = [null, 'rgba(34,211,238,0.55)', 'rgba(247,120,186,0.55)', 'rgba(247,201,72,0.55)'];
  const DIRS = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }]; // U R D L

  let canvas, ctx;
  let board;                 // COLS*ROWS ints: 0 empty, 1 p1 trail, 2 p2 trail
  let riders;                // [{x,y,dir,nextDir,alive,color}, ...] index 0 = P1, 1 = P2/AI
  let twoPlayer = false;
  const VALE_KEY = 'cycles-vale';
  const VALE_ORDER = ['easy', 'normal', 'hard'];
  let valeTier = 'normal';
  try {
    const saved = localStorage.getItem(VALE_KEY);
    if (VALE_ORDER.includes(saved)) valeTier = saved;
  } catch {}
  let thirdAI = false;       // P5: three-cycle free-for-all
  let running, gameOver, paused, roundMsg;
  let gameLoop, speed;
  let survivedTicks;
  let wins, losses;          // this-session round tally (both modes)
  let streak, bestStreak;    // consecutive vs-AI round wins, persisted
  let particles = [];
  const sfx = Utils.sfx;

  function idx(x, y) { return y * COLS + x; }
  function inBounds(x, y) { return x >= 0 && x < COLS && y >= 0 && y < ROWS; }

  function init() {
    canvas = document.getElementById('cycles-canvas');
    if (!canvas) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = WIDTH * dpr;
    canvas.height = HEIGHT * dpr;
    canvas.style.width = WIDTH + 'px';
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    syncValeBtn();
    bestStreak = Utils.highScore.load('cycles-streak');
    streak = 0; wins = 0; losses = 0;
    running = false; gameOver = false; paused = false; roundMsg = null;
    updateInfo();
    draw();

    document.addEventListener('keydown', Utils.whenViewActive('view-lightcycles', handleKey));

    const overlayEl = document.getElementById('cycles-overlay');
    if (overlayEl) overlayEl.addEventListener('click', () => { if (gameOver) start(); });

    // Mobile swipe steers P1 (solo mode is the touch experience; 2P shares
    // one keyboard by design and the mode button says so).
    let touchStartX, touchStartY;
    canvas.addEventListener('touchstart', e => {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    });
    canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    canvas.addEventListener('touchend', e => {
      if (paused) return;
      if (!running) { start(); return; }
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > Math.abs(dy)) steer(0, dx > 30 ? 1 : dx < -30 ? 3 : -1);
      else steer(0, dy > 30 ? 2 : dy < -30 ? 0 : -1);
    });
  }

  function toggleMode() {
    twoPlayer = !twoPlayer;
    const btn = document.getElementById('cycles-mode-btn');
    if (btn) {
      btn.textContent = twoPlayer ? 'Mode: 2 PLAYERS' : 'Mode: VS AI';
      btn.style.borderColor = twoPlayer ? '#F778BA' : '';
      btn.style.color = twoPlayer ? '#F778BA' : '';
    }
    // A mode switch ends any round in progress — the streak only means
    // something if every round in it was played against the AI.
    clearInterval(gameLoop);
    running = false; gameOver = false; paused = false; roundMsg = null;
    wins = 0; losses = 0; streak = 0;
    syncPause();
    updateInfo();
    clearOverlay();
    draw();
  }

  function start() {
    board = new Int8Array(COLS * ROWS);
    riders = [
      { x: 6, y: Math.floor(ROWS / 2), dir: 1, nextDir: 1, alive: true, color: P1_COLOR },
      { x: COLS - 7, y: Math.floor(ROWS / 2), dir: 3, nextDir: 3, alive: true, color: P2_COLOR },
    ];
    if (thirdAI) {
      riders.push({ x: Math.floor(COLS / 2), y: 3, dir: 2, nextDir: 2, alive: true, color: P3_COLOR });
    }
    riders.forEach((r, i) => { board[idx(r.x, r.y)] = i + 1; });
    particles = [];
    survivedTicks = 0;
    speed = 95;
    running = true; gameOver = false; paused = false; roundMsg = null;
    syncPause();
    sfx('start');
    const overlay = document.getElementById('cycles-overlay');
    if (overlay) overlay.style.display = 'none';
    updateInfo();
    clearInterval(gameLoop);
    gameLoop = setInterval(tick, speed);
  }

  // Steering: absolute directions, 180° turns ignored (that's instant
  // death into your own trail and always a misclick).
  function steer(who, dir) {
    if (dir < 0 || !riders || !riders[who] || !riders[who].alive) return;
    if ((dir + 2) % 4 === riders[who].dir) return;
    riders[who].nextDir = dir;
  }

  function handleKey(e) {
    if (e.key === 'p' || e.key === 'P') { e.preventDefault(); togglePause(); return; }
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); restart(); return; }
    if (paused) { e.preventDefault(); return; }
    const startKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'w', 'W', 'a', 'A', 's', 'S', 'd', 'D'];
    if (!running && startKeys.includes(e.key)) { e.preventDefault(); start(); return; }
    if (!running) return;

    // In solo mode both control schemes steer the one human. In 2P, WASD
    // is Player 1 (cyan, left start) and arrows are Player 2 (pink, right).
    const arrowsWho = twoPlayer ? 1 : 0;
    switch (e.key) {
      case 'ArrowUp':    steer(arrowsWho, 0); break;
      case 'ArrowRight': steer(arrowsWho, 1); break;
      case 'ArrowDown':  steer(arrowsWho, 2); break;
      case 'ArrowLeft':  steer(arrowsWho, 3); break;
      case 'w': case 'W': steer(0, 0); break;
      case 'd': case 'D': steer(0, 1); break;
      case 's': case 'S': steer(0, 2); break;
      case 'a': case 'A': steer(0, 3); break;
      default: return;
    }
    e.preventDefault();
  }

  // ---- AI ----
  // Ray length in each candidate direction, then a bounded flood-fill to
  // tell an open corridor from a dead-end pocket when rays are close.
  function rayLength(cells, x, y, dir) {
    let d = 0;
    let cx = x + DIRS[dir].x, cy = y + DIRS[dir].y;
    while (inBounds(cx, cy) && cells[idx(cx, cy)] === 0 && d < 24) {
      d++; cx += DIRS[dir].x; cy += DIRS[dir].y;
    }
    return d;
  }

  function openPocket(cells, x, y, dir, cap) {
    const sx = x + DIRS[dir].x, sy = y + DIRS[dir].y;
    if (!inBounds(sx, sy) || cells[idx(sx, sy)] !== 0) return 0;
    const seen = new Set([idx(sx, sy)]);
    const queue = [[sx, sy]];
    let count = 0;
    while (queue.length && count < cap) {
      const [cx, cy] = queue.shift();
      count++;
      for (const d of DIRS) {
        const nx = cx + d.x, ny = cy + d.y;
        const i = idx(nx, ny);
        if (inBounds(nx, ny) && cells[i] === 0 && !seen.has(i)) { seen.add(i); queue.push([nx, ny]); }
      }
    }
    return count;
  }

  function rayLen(x, y, dir) { return rayLength(board, x, y, dir); }

  function pocketSize(x, y, dir, cap) { return openPocket(board, x, y, dir, cap); }

  // Vale only turns into an open cell. When a longer road is open she
  // leaves it: easy takes the shortest, hard the next-best, normal one
  // in between. A single open road is the one she cannot leave.
  function aiPick(cands, tier) {
    const open = (cands || []).filter(c => c && c.ray > 0);
    if (!open.length) return null;
    const ranked = open.slice().sort((a, b) => b.pocket - a.pocket || b.ray - a.ray || a.dir - b.dir);
    const best = ranked[0];
    const worse = ranked.filter(o => o.pocket < best.pocket || (o.pocket === best.pocket && o.ray < best.ray));
    let pick = best;
    if (worse.length) {
      if (tier === 'easy') pick = worse[worse.length - 1];
      else if (tier === 'hard') pick = worse[0];
      else pick = worse[Math.floor((worse.length - 1) / 2)];
    }
    return { dir: pick.dir, ray: pick.ray, pocket: pick.pocket, bestPocket: best.pocket, bestRay: best.ray };
  }

  function valeWords() {
    if (twoPlayer || !running) return '';
    if (valeTier === 'easy') return 'Vale: I take the short road.';
    if (valeTier === 'hard') return 'Vale: I leave the long road.';
    return 'Vale: I pick a road in the middle.';
  }

  function syncValeBtn() {
    const btn = document.getElementById('cycles-vale');
    if (!btn) return;
    const label = valeTier.charAt(0).toUpperCase() + valeTier.slice(1);
    btn.textContent = 'Vale: ' + label;
  }

  function cycleVale() {
    valeTier = VALE_ORDER[(VALE_ORDER.indexOf(valeTier) + 1) % VALE_ORDER.length];
    try { localStorage.setItem(VALE_KEY, valeTier); } catch {}
    syncValeBtn();
    draw();
  }

  function aiSteer(who) {
    const ai = riders[who];
    const options = [ai.dir, (ai.dir + 3) % 4, (ai.dir + 1) % 4];
    const cands = options.map(d => ({
      dir: d,
      ray: rayLen(ai.x, ai.y, d),
      pocket: pocketSize(ai.x, ai.y, d, 90),
    }));
    const pick = aiPick(cands, valeTier);
    ai.vale = pick;
    if (pick) ai.nextDir = pick.dir;
  }

  function tick() {
    if (window.EurekaFocus && window.EurekaFocus.held()) return;
    if (!twoPlayer && riders[1].alive) aiSteer(1);
    if (riders[2] && riders[2].alive) aiSteer(2);
    survivedTicks++;

    // Move all live riders simultaneously: claim first, then judge, so
    // head-to-head collisions kill both instead of whoever moved second.
    const targets = riders.map(r => {
      if (!r.alive) return null;
      r.dir = r.nextDir;
      return { x: r.x + DIRS[r.dir].x, y: r.y + DIRS[r.dir].y };
    });

    const crashed = riders.map(() => false);
    for (let i = 0; i < riders.length; i++) {
      const t = targets[i];
      if (t && (!inBounds(t.x, t.y) || board[idx(t.x, t.y)] !== 0)) crashed[i] = true;
    }
    for (let i = 0; i < riders.length; i++) {
      for (let j = i + 1; j < riders.length; j++) {
        if (targets[i] && targets[j] &&
            targets[i].x === targets[j].x && targets[i].y === targets[j].y) {
          crashed[i] = crashed[j] = true;   // head-on into the same cell
        }
      }
    }

    for (let i = 0; i < riders.length; i++) {
      if (!targets[i]) continue;
      if (crashed[i]) {
        riders[i].alive = false;
        spawnBurst(riders[i].x, riders[i].y, riders[i].color);
      } else {
        riders[i].x = targets[i].x;
        riders[i].y = targets[i].y;
        board[idx(targets[i].x, targets[i].y)] = i + 1;
      }
    }

    // Ramp the pace every ~4 seconds so long duels tighten.
    if (survivedTicks % 40 === 0 && speed > 55) {
      speed -= 5;
      clearInterval(gameLoop);
      gameLoop = setInterval(tick, speed);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx; p.y += p.vy; p.life -= 1;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Round runs until at most one rider is left standing — with a third
    // rider on the grid the first crash just thins the field.
    if (riders.filter(r => r.alive).length <= 1) return endRound();
    draw();
  }

  function endRound() {
    running = false;
    gameOver = true;
    clearInterval(gameLoop);
    Effects.shakeCanvas(canvas, 8, 300);

    const survivor = riders.findIndex(r => r.alive);
    let title;
    if (survivor === -1) {
      title = riders.length > 2 ? 'EVERYBODY CRASHED — draw' : 'DOUBLE CRASH — draw';
      sfx('die');
    } else if (survivor === 0) {
      wins++;
      title = twoPlayer ? 'Player 1 takes the round!' : 'You take the round!';
      sfx('bonus');
      if (!twoPlayer) {
        streak++;
        bestStreak = Utils.highScore.save('cycles-streak', streak, bestStreak);
      }
    } else {
      losses++;
      title = survivor === 2 ? 'The gold rival takes the round.'
        : (twoPlayer ? 'Player 2 takes the round!' : 'The AI takes the round.');
      sfx('die');
      if (!twoPlayer) streak = 0;
    }
    roundMsg = title;
    updateInfo();
    draw();

    const lines = twoPlayer
      ? [`P1 ${wins} &nbsp;·&nbsp; P2 ${losses}`]
      : [`Streak: ${streak} &nbsp;·&nbsp; Best: ${bestStreak}`];
    Utils.showGameOver('cycles-overlay', {
      lines: [title, ...lines],
      hint: 'Press SPACE or tap for the next round',
    });
  }

  function spawnBurst(cx, cy, color) {
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 5;
      particles.push({
        x: cx * GRID + GRID / 2, y: cy * GRID + GRID / 2,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 5 + Math.random() * 5, color,
      });
    }
  }

  function updateInfo() {
    const winsEl = document.getElementById('cycles-wins');
    const lossEl = document.getElementById('cycles-losses');
    const streakEl = document.getElementById('cycles-streak');
    const bestEl = document.getElementById('cycles-best');
    if (winsEl) winsEl.textContent = wins;
    if (lossEl) lossEl.textContent = losses;
    if (streakEl) streakEl.textContent = twoPlayer ? '—' : streak;
    if (bestEl) bestEl.textContent = bestStreak;
  }

  function draw() {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 0.5;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath(); ctx.moveTo(x * GRID, 0); ctx.lineTo(x * GRID, HEIGHT); ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath(); ctx.moveTo(0, y * GRID); ctx.lineTo(WIDTH, y * GRID); ctx.stroke();
    }

    // Trails
    if (board) {
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const v = board[idx(x, y)];
          if (!v) continue;
          ctx.fillStyle = TRAIL_COLORS[v] || TRAIL_COLORS[2];
          ctx.fillRect(x * GRID + 1, y * GRID + 1, GRID - 2, GRID - 2);
        }
      }
    }

    if (riders && running && !paused) {
      ctx.strokeStyle = '#7ee0ff';
      ctx.lineWidth = 2;
      for (const r of riders) {
        if (!r.alive || !r.vale) continue;
        const d = DIRS[r.vale.dir];
        ctx.strokeRect((r.x + d.x) * GRID + 2, (r.y + d.y) * GRID + 2, GRID - 4, GRID - 4);
      }
    }
    const valeLine = document.getElementById('cycles-vale-line');
    if (valeLine) {
      const text = valeWords();
      if (valeLine.textContent !== text) valeLine.textContent = text;
      valeLine.hidden = !text;
    }

    // Rider heads, glowing
    if (riders) {
      for (const r of riders) {
        if (!r.alive) continue;
        ctx.fillStyle = r.color;
        ctx.shadowColor = r.color;
        ctx.shadowBlur = 12;
        ctx.fillRect(r.x * GRID, r.y * GRID, GRID, GRID);
        ctx.shadowBlur = 0;
      }
    }

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 6));
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    if (paused && running) {
      ctx.fillStyle = 'rgba(13, 17, 23, 0.55)';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = '#E6EDF3';
      ctx.font = '600 28px Outfit, Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused', WIDTH / 2, HEIGHT / 2);
      ctx.textAlign = 'left';
    }

    if (!running && !gameOver) {
      ctx.fillStyle = 'rgba(13, 17, 23, 0.7)';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = '#E6EDF3';
      ctx.font = '20px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Press any key or tap to ride', WIDTH / 2, HEIGHT / 2);
      ctx.font = '12px Inter, sans-serif';
      ctx.fillStyle = '#7D8590';
      ctx.fillText(twoPlayer
        ? 'P1: WASD (cyan) · P2: Arrow keys (pink) — one keyboard'
        : 'Arrows / WASD / swipe · trap the AI in your trail', WIDTH / 2, HEIGHT / 2 + 24);
      ctx.textAlign = 'left';
    }
  }

  // Take the game-over card down. Anything that clears `gameOver` has to do
  // this too: the card is opaque and covers the board, and its own click
  // handler only fires while `gameOver` is set — so a card left behind is a
  // dead control over a live game, and on touch it hides the only way to
  // start the next round.
  function clearOverlay() {
    const ov = document.getElementById('cycles-overlay');
    if (ov) ov.style.display = 'none';
  }

  function syncPause() {
    const btn = document.getElementById('cycles-pause');
    if (btn) btn.textContent = paused ? 'Resume' : 'Pause';
  }

  function togglePause() {
    if (!running || gameOver) return;
    paused = !paused;
    if (paused) clearInterval(gameLoop);
    else gameLoop = setInterval(tick, speed);
    syncPause();
    draw();
  }

  function restart() { start(); }

  function destroy() {
    clearInterval(gameLoop);
    // Shell re-inits a view only once and won't redraw on return — paint the
    // idle start screen now so returning doesn't show a frozen frame.
    running = false; gameOver = false; paused = false; roundMsg = null;
    syncPause();
    clearOverlay();
    draw();
  }

  // P5: third-rider toggle. A mode change mid-round resets tallies for the
  // same reason toggleMode does — the streak only means something if every
  // round in it was played on the same grid.
  function toggleThird() {
    thirdAI = !thirdAI;
    const btn = document.getElementById('cycles-third-btn');
    if (btn) {
      btn.textContent = thirdAI ? 'Riders: 3' : 'Riders: 2';
      btn.style.borderColor = thirdAI ? P3_COLOR : '';
      btn.style.color = thirdAI ? P3_COLOR : '';
    }
    clearInterval(gameLoop);
    running = false; gameOver = false; paused = false; roundMsg = null;
    wins = 0; losses = 0; streak = 0;
    syncPause();
    updateInfo();
    clearOverlay();
    draw();
  }

  return {
    init, start, destroy, toggleMode, toggleThird, togglePause, restart, cycleVale,
    rules: { cols: COLS, rows: ROWS, rayLength, openPocket, aiPick },
  };
})();
