/* ============================================
   NEON BREAKER — a brick-breaker with juice.
   Paddle (mouse/touch), ball with trail, multi-hit
   neon bricks, particles, combos, lives, levels,
   and power-ups (multiball / wide paddle / slow).
   Follows the arcade module pattern.
   ============================================ */

const BreakoutGame = (() => {
  const WIDTH = 720, HEIGHT = 520;
  const COLS = 11, ROWS = 6;
  const BRICK_W = 56, BRICK_H = 22, BRICK_GAP = 6;
  const GRID_TOP = 60, GRID_LEFT = (WIDTH - (COLS * (BRICK_W + BRICK_GAP) - BRICK_GAP)) / 2;
  const PADDLE_W = 108, PADDLE_H = 12, PADDLE_Y = HEIGHT - 34;
  const BALL_R = 7;
  // Hard cap on ball speed (px per 16.667ms frame) — without this, high
  // levels (speed = 4.4 + level*0.35) combined with the dt clamp (up to
  // 2.2) can move the ball farther per frame than the paddle/brick
  // thickness, tunneling straight through them.
  const BALL_SPEED_MAX = 11;
  const ROW_COLORS = ['#F778BA', '#F85149', '#F0883E', '#D29922', '#3FB950', '#58A6FF'];

  let canvas, ctx;
  let paddleX, paddleW;
  let balls, bricks, particles, powerups;
  let score, high, lives, level, combo;
  let running, launched, gameOver, paused;
  let stickyLeft = 0;                 // sticky-paddle catches remaining
  let slowUntil, wideUntil;
  let pointerX = null;
  let lensLevel = 'fair';
  // Lens marks the brick the ball is flying toward. They never hit it.
  const LENS = {
    quiet: { id: 'quiet', reach: 150 },
    fair: { id: 'fair', reach: 320 },
    sharp: { id: 'sharp', reach: 900 },
  };

  const loop = Utils.gameLoop(dt => {
    if (running && !gameOver && !paused) update(dt);
    draw();
  });

  function init() {
    canvas = document.getElementById('breakout-canvas');
    if (!canvas) return;
    // Size the backing store to CSS px * devicePixelRatio for crisp HiDPI
    // rendering; game logic keeps using WIDTH/HEIGHT (CSS/logical) coords.
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = WIDTH * dpr; canvas.height = HEIGHT * dpr;
    canvas.style.width = WIDTH + 'px';
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    high = Utils.highScore.load('breakout-high');
    lensLevel = loadLens();
    const lensSel = document.getElementById('breakout-lens-level');
    if (lensSel) {
      lensSel.value = lensLevel;
      if (!lensSel.dataset.bound) {
        lensSel.dataset.bound = '1';
        lensSel.addEventListener('change', () => setLens(lensSel.value));
      }
    }
    resetGame(false);

    canvas.addEventListener('mousemove', e => { const x = relX(e.clientX); if (x != null) pointerX = x; });
    canvas.addEventListener('mousedown', () => { if (!paused) launch(); });
    const overEl = document.getElementById('breakout-overlay');
    if (overEl && !overEl.dataset.bound) {
      overEl.dataset.bound = '1';
      // The card covers the table, so a click never reached the canvas.
      overEl.addEventListener('click', () => { if (gameOver) start(); });
    }
    canvas.addEventListener('touchstart', e => { const x = relX(e.touches[0].clientX); if (x != null) pointerX = x; if (!paused) launch(); e.preventDefault(); }, { passive: false });
    canvas.addEventListener('touchmove', e => { const x = relX(e.touches[0].clientX); if (x != null) pointerX = x; e.preventDefault(); }, { passive: false });
    document.addEventListener('keydown', Utils.whenViewActive('view-breakout', onKey));
    updateInfo();
    draw();
  }

  // A collapsed canvas (width 0 during a rotation) used to produce Infinity,
  // and 0/0 produced NaN. Math.min/Math.max do not rescue NaN, so the paddle
  // stayed off the board until the next good pointer event — and an arrow
  // key, which reads paddleX, kept writing NaN back.
  function pointerXFrom(clientX, rect) {
    if (!rect || !(rect.width > 0) || !Number.isFinite(clientX)) return null;
    const x = (clientX - rect.left) * (WIDTH / rect.width);
    return Number.isFinite(x) ? x : null;
  }

  function settlePaddle(x, w) {
    if (!Number.isFinite(x) || !Number.isFinite(w) || w < 0) return (WIDTH - PADDLE_W) / 2;
    return Math.max(0, Math.min(WIDTH - w, x));
  }

  function relX(clientX) {
    return pointerXFrom(clientX, canvas.getBoundingClientRect());
  }

  function onKey(e) {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { e.preventDefault(); togglePause(); return; }
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); start(); return; }
    if (paused) return;
    if (e.key === ' ' || e.key === 'ArrowUp') { launch(); e.preventDefault(); }
    else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { pointerX = (paddleX + paddleW / 2) - 44; e.preventDefault(); }
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { pointerX = (paddleX + paddleW / 2) + 44; e.preventDefault(); }
  }

  function resetGame(startRun) {
    paddleW = PADDLE_W;
    paddleX = (WIDTH - paddleW) / 2;
    score = 0; lives = 3; level = 1; combo = 0;
    slowUntil = 0; wideUntil = 0; stickyLeft = 0;
    particles = []; powerups = [];
    buildLevel();
    resetBall();
    gameOver = false;
    paused = false;
    running = !!startRun;
    syncPause();
    launched = false;
    updateInfo();
  }

  // P6: shaped wall layouts, cycling with the level so each stage reads
  // differently at a glance. Each entry answers "does cell (r,c) hold a
  // brick?" for a wall of `rows` rows × 11 cols (center col 5).
  const LAYOUTS = [
    { name: 'WALL',     keep: () => true },
    { name: 'CHECKER',  keep: (r, c) => (r + c) % 2 === 0 },
    { name: 'DIAMOND',  keep: (r, c, rows) => {
        const cr = (rows - 1) / 2;
        return Math.abs(c - 5) / 5 + Math.abs(r - cr) / Math.max(cr, 1) <= 1.001;
      } },
    { name: 'PILLARS',  keep: (r, c) => r === 0 || c % 2 === 0 },
    { name: 'ARCH',     keep: (r, c, rows) => !(r >= 2 && r < rows && Math.abs(c - 5) <= 2) },
    { name: 'RUBBLE',   keep: () => Math.random() >= 0.2 },
  ];

  function buildLevel() {
    bricks = [];
    const rows = Math.min(ROWS, 3 + level);
    const layout = LAYOUTS[(level - 1) % LAYOUTS.length];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!layout.keep(r, c, rows)) continue;
        const hp = r < 2 && level >= 2 ? 2 : (Math.random() < 0.12 + level * 0.03 ? 2 : 1);
        bricks.push({
          x: GRID_LEFT + c * (BRICK_W + BRICK_GAP),
          y: GRID_TOP + r * (BRICK_H + BRICK_GAP),
          hp, maxHp: hp,
          color: ROW_COLORS[r % ROW_COLORS.length],
        });
      }
    }
    layoutName = layout.name;
    layoutFlashUntil = performance.now() + 2200;
  }
  let layoutName = '', layoutFlashUntil = 0;

  function serveSpeed(lvl) {
    return Math.min(BALL_SPEED_MAX, 4.4 + lvl * 0.35);
  }

  // hit is -1 at the left edge of the paddle and +1 at the right.
  // Straight up is the middle. The ball keeps its current speed.
  function paddleAim(hit, speed) {
    const ang = -Math.PI / 2 + hit * (Math.PI / 3);
    return { vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed };
  }

  // Reflect on the shallower overlap and push the ball back out, so a
  // shallow hit does not stay inside the brick and score twice.
  function reflectBrick(x, y, vx, vy, brickX, brickY, radius, bw, bh) {
    if (!(x + radius > brickX && x - radius < brickX + bw &&
          y + radius > brickY && y - radius < brickY + bh)) return null;
    const overlapX = Math.min(x + radius - brickX, brickX + bw - (x - radius));
    const overlapY = Math.min(y + radius - brickY, brickY + bh - (y - radius));
    if (overlapX < overlapY) {
      return {
        x: x + ((x < brickX + bw / 2) ? -overlapX : overlapX),
        y: y,
        vx: -vx,
        vy: vy,
      };
    }
    return {
      x: x,
      y: y + ((y < brickY + bh / 2) ? -overlapY : overlapY),
      vx: vx,
      vy: -vy,
    };
  }

  function lensBrick(x, y, vx, vy, list, reach, fieldW, fieldH) {
    const speed = Math.hypot(vx, vy);
    if (speed < 0.01 || !list) return -1;
    const w = fieldW || WIDTH;
    const h = fieldH || HEIGHT;
    let px = x, py = y;
    let dx = vx / speed, dy = vy / speed;
    const limit = reach == null ? 900 : reach;
    for (let dist = 4; dist <= limit; dist += 4) {
      px += dx * 4;
      py += dy * 4;
      if (px < 0) { px = -px; dx = Math.abs(dx); }
      if (px > w) { px = w - (px - w); dx = -Math.abs(dx); }
      if (py < 0) { py = -py; dy = Math.abs(dy); }
      if (py > h) return -1;
      for (let i = 0; i < list.length; i++) {
        const brick = list[i];
        if (!brick || brick.hp <= 0) continue;
        const bw = brick.w || BRICK_W, bh = brick.h || BRICK_H;
        if (px >= brick.x && px <= brick.x + bw && py >= brick.y && py <= brick.y + bh) return i;
      }
    }
    return -1;
  }

  function lensNote(mark, flying) {
    if (!flying) return 'Lens is watching.';
    if (mark < 0) return 'Lens sees open sky.';
    return 'Lens: that brick.';
  }

  function currentLens() {
    if (!launched || !balls.length || paused || gameOver) return -1;
    const ball = balls[0];
    const reach = (LENS[lensLevel] || LENS.fair).reach;
    return lensBrick(ball.x, ball.y, ball.vx, ball.vy, bricks, reach);
  }

  function paintLens() {
    const el = document.getElementById('breakout-lens');
    if (!el) return;
    const mark = currentLens();
    el.textContent = lensNote(mark, launched && running && !gameOver);
  }

  function loadLens() {
    try {
      const saved = localStorage.getItem('breakout-lens');
      if (saved === 'quiet' || saved === 'fair' || saved === 'sharp') return saved;
    } catch (e) { /* private mode */ }
    return 'fair';
  }

  function setLens(levelId) {
    if (!LENS[levelId]) return;
    lensLevel = levelId;
    try { localStorage.setItem('breakout-lens', levelId); } catch (e) { /* private mode */ }
    const sel = document.getElementById('breakout-lens-level');
    if (sel && sel.value !== levelId) sel.value = levelId;
    paintLens();
  }

  function resetBall() {
    launched = false;
    const speed = serveSpeed(level);
    balls = [{
      x: WIDTH / 2, y: PADDLE_Y - BALL_R - 1,
      vx: 0, vy: 0, speed, trail: [],
    }];
  }

  function start() {
    resetGame(true);
    const ov = document.getElementById('breakout-overlay');
    if (ov) ov.style.display = 'none';
    loop.start();
  }

  function launch() {
    if (gameOver) { start(); return; }
    if (!running) { start(); return; }
    if (launched) {
      // Release any balls caught by the sticky paddle, aimed by position.
      let released = false;
      for (const b of balls) {
        if (b.stuck == null) continue;
        const hit = (b.x - (paddleX + paddleW / 2)) / (paddleW / 2);
        const sp = b.relSpeed || b.speed;
        const aim = paddleAim(hit, sp);
        b.vx = aim.vx;
        b.vy = aim.vy;
        b.stuck = null;
        released = true;
      }
      if (released) sfx('start');
      paintNext();
      return;
    }
    launched = true;
    const b = balls[0];
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.5;
    b.vx = Math.cos(angle) * b.speed;
    b.vy = Math.sin(angle) * b.speed;
    sfx('start');
    paintNext();
  }

  function update(dt) {
    // Paddle follows pointer (smoothed). Scaled by dt so the easing
    // reaches the same real-time speed regardless of frame rate.
    const targetW = now() < wideUntil ? PADDLE_W * 1.6 : PADDLE_W;
    paddleW += (targetW - paddleW) * Math.min(1, 0.2 * dt);
    if (Number.isFinite(pointerX)) {
      const want = pointerX - paddleW / 2;
      paddleX += (want - paddleX) * Math.min(1, 0.4 * dt);
    }
    paddleX = settlePaddle(paddleX, paddleW);

    const slow = now() < slowUntil ? 0.62 : 1;

    if (!launched) {
      balls[0].x = paddleX + paddleW / 2;
      balls[0].y = PADDLE_Y - BALL_R - 1;
    }

    for (let bi = balls.length - 1; bi >= 0; bi--) {
      const b = balls[bi];
      if (!launched) break;
      if (b.stuck != null) {
        // Riding the sticky paddle — released by click/Space in launch().
        b.x = Math.max(BALL_R, Math.min(WIDTH - BALL_R, paddleX + b.stuck));
        b.y = PADDLE_Y - BALL_R - 1;
        continue;
      }
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 10) b.trail.shift();
      b.x += b.vx * dt * slow;
      b.y += b.vy * dt * slow;

      // Walls
      if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx); sfx('move'); }
      if (b.x > WIDTH - BALL_R) { b.x = WIDTH - BALL_R; b.vx = -Math.abs(b.vx); sfx('move'); }
      if (b.y < BALL_R) { b.y = BALL_R; b.vy = Math.abs(b.vy); sfx('move'); }

      // Paddle
      if (b.vy > 0 && b.y + BALL_R >= PADDLE_Y && b.y - BALL_R <= PADDLE_Y + PADDLE_H &&
          b.x >= paddleX - BALL_R && b.x <= paddleX + paddleW + BALL_R) {
        const hit = (b.x - (paddleX + paddleW / 2)) / (paddleW / 2); // -1..1
        const sp = Math.hypot(b.vx, b.vy);
        if (stickyLeft > 0) {
          // Catch it — aim at leisure, release with click/Space.
          stickyLeft--;
          b.stuck = b.x - paddleX;
          b.relSpeed = sp;
          b.vx = b.vy = 0;
          b.y = PADDLE_Y - BALL_R - 1;
          combo = 0;
          sfx('lock');
          continue;
        }
        const aim = paddleAim(hit, sp);
        b.vx = aim.vx;
        b.vy = aim.vy;
        b.y = PADDLE_Y - BALL_R - 1;
        combo = 0;
        sfx('bounce');
      }

      // Bricks
      for (let i = bricks.length - 1; i >= 0; i--) {
        const br = bricks[i];
        const bounced = reflectBrick(b.x, b.y, b.vx, b.vy, br.x, br.y, BALL_R, BRICK_W, BRICK_H);
        if (bounced) {
          b.x = bounced.x;
          b.y = bounced.y;
          b.vx = bounced.vx;
          b.vy = bounced.vy;
          br.hp--;
          if (br.hp <= 0) {
            combo++;
            const gain = 10 * Math.min(combo, 8);
            score += gain;
            spawnShards(br);
            maybeDropPowerup(br);
            bricks.splice(i, 1);
            sfx('eat');
            Effects.shakeCanvas(canvas, 2 + Math.min(combo, 8) * 0.5, 120);
            if (combo > 1 && combo % 4 === 0) sfx('bonus');
          } else {
            sfx('move');
          }
          high = Utils.highScore.save('breakout-high', score, high);
          updateInfo();
          break;
        }
      }

      // Fell off the bottom
      if (b.y > HEIGHT + BALL_R) {
        balls.splice(bi, 1);
        if (balls.length === 0) loseLife();
      }
    }

    // Power-ups fall
    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      p.y += 2.4 * dt;
      p.spin += 0.1 * dt;
      if (p.y > PADDLE_Y - 4 && p.y < PADDLE_Y + PADDLE_H + 10 &&
          p.x > paddleX - 10 && p.x < paddleX + paddleW + 10) {
        applyPowerup(p.kind);
        powerups.splice(i, 1);
        sfx('bonus');
      } else if (p.y > HEIGHT + 12) {
        powerups.splice(i, 1);
      }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const s = particles[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 0.12 * dt; s.life -= dt;
      if (s.life <= 0) particles.splice(i, 1);
    }

    // Level clear
    if (bricks.length === 0 && !gameOver) {
      level++;
      sfx('clear');
      buildLevel();
      resetBall();
      updateInfo(); // reflect the new level immediately, not on next brick
    }
  }

  function loseLife() {
    lives--;
    combo = 0;
    sfx('die');
    Effects.shakeCanvas(canvas, 10, 350);
    if (lives <= 0) { endGame(); return; }
    resetBall();
    updateInfo();
  }

  function endGame() {
    running = false; gameOver = true;
    sfx('over');
    high = Utils.highScore.save('breakout-high', score, high);
    Utils.showGameOver('breakout-overlay', {
      lines: ['Score: ' + score + ' &nbsp;·&nbsp; Level: ' + level],
      hint: 'Press R or Space, or click, to play again',
    });
    updateInfo();
  }

  function spawnShards(br) {
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1 + Math.random() * 3;
      particles.push({
        x: br.x + BRICK_W / 2, y: br.y + BRICK_H / 2,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
        life: 18 + Math.random() * 14, color: br.color,
      });
    }
  }

  function maybeDropPowerup(br) {
    if (Math.random() < 0.12) {
      // Rare +1 life, occasional sticky paddle, otherwise the classics.
      const roll = Math.random();
      const kind = roll < 0.08 ? 'life'
                 : roll < 0.30 ? 'sticky'
                 : ['multi', 'wide', 'slow'][Math.floor(Math.random() * 3)];
      powerups.push({
        x: br.x + BRICK_W / 2, y: br.y + BRICK_H / 2,
        kind, spin: 0,
      });
    }
  }

  function applyPowerup(kind) {
    if (kind === 'wide') wideUntil = now() + 9000;
    else if (kind === 'slow') slowUntil = now() + 7000;
    else if (kind === 'sticky') stickyLeft = 3;
    else if (kind === 'life') { lives++; updateInfo(); }
    else if (kind === 'multi') {
      const src = balls[0];
      if (src && launched) {
        for (let k = 0; k < 2; k++) {
          const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.2;
          const sp = Math.hypot(src.vx, src.vy) || src.speed;
          balls.push({ x: src.x, y: src.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, speed: src.speed, trail: [] });
        }
      }
    }
  }

  const POWER_META = { multi: { c: '#58A6FF', t: '×3' }, wide: { c: '#3FB950', t: '↔' }, slow: { c: '#D29922', t: '⏱' },
                       sticky: { c: '#F778BA', t: '⊙' }, life: { c: '#F85149', t: '♥' } };

  function now() { return performance.now(); }
  const sfx = Utils.sfx;

  function updateInfo() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('breakout-score', score);
    set('breakout-high', high);
    set('breakout-level', level);
    set('breakout-lives', '♥'.repeat(Math.max(0, lives)) || '—');
    paintNext();
  }

  function paintCta() {
    const restart = document.querySelector('#view-breakout .game-controls button[data-key="R"]');
    const pauseBtn = document.getElementById('breakout-pause');
    const idle = !running || gameOver;
    if (restart) restart.classList.toggle('primary', idle);
    if (pauseBtn) pauseBtn.classList.toggle('primary', !!paused && !idle);
  }

  function paintNext() {
    paintCta();
    const next = document.getElementById('breakout-next');
    if (!next) return;
    if (gameOver) next.textContent = 'Click or Space for a new run';
    else if (paused) next.textContent = 'Esc resumes';
    else if (running && balls && balls.some(b => b.stuck != null)) next.textContent = 'Click or Space to release';
    else if (running && !launched) next.textContent = 'Click or Space to launch';
    else if (running) next.textContent = 'Clear the bricks';
    else next.textContent = 'Click the board to start';
  }

  function draw() {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // subtle grid glow
    ctx.strokeStyle = 'rgba(255,255,255,0.02)';
    ctx.lineWidth = 1;
    for (let x = 0; x < WIDTH; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, HEIGHT); ctx.stroke(); }

    // bricks
    for (const br of bricks) {
      const alpha = br.hp < br.maxHp ? 0.55 : 1;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = br.color;
      ctx.shadowColor = br.color; ctx.shadowBlur = 12;
      roundRect(br.x, br.y, BRICK_W, BRICK_H, 4); ctx.fill();
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      if (br.maxHp > 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(br.x + 3, br.y + 3, 4, 4);
      }
    }
    const lensAt = currentLens();
    if (lensAt >= 0 && bricks[lensAt]) {
      const br = bricks[lensAt];
      ctx.strokeStyle = '#7ee0ff';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#7ee0ff';
      ctx.shadowBlur = 8;
      ctx.strokeRect(br.x - 2, br.y - 2, BRICK_W + 4, BRICK_H + 4);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#7ee0ff';
      ctx.font = '700 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Lens', br.x + BRICK_W / 2, br.y - 3);
    }
    paintLens();
    paintNext();

    // particles
    for (const s of particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, s.life / 20));
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;

    // power-ups
    for (const p of powerups) {
      const m = POWER_META[p.kind];
      ctx.fillStyle = m.c; ctx.shadowColor = m.c; ctx.shadowBlur = 12;
      roundRect(p.x - 12, p.y - 9, 24, 18, 5); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0d1117'; ctx.font = 'bold 12px JetBrains Mono, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(m.t, p.x, p.y + 1);
    }
    ctx.textBaseline = 'alphabetic';

    // balls + trails
    for (const b of balls) {
      for (let i = 0; i < b.trail.length; i++) {
        ctx.globalAlpha = (i / b.trail.length) * 0.4;
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath(); ctx.arc(b.trail[i].x, b.trail[i].y, BALL_R * (i / b.trail.length), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#22d3ee'; ctx.shadowColor = '#22d3ee'; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }

    // paddle
    ctx.fillStyle = '#22d3ee'; ctx.shadowColor = '#22d3ee'; ctx.shadowBlur = 14;
    roundRect(paddleX, PADDLE_Y, paddleW, PADDLE_H, 6); ctx.fill();
    ctx.shadowBlur = 0;

    // combo flash
    if (combo > 1 && launched) {
      ctx.fillStyle = 'rgba(34,211,238,' + Math.min(0.9, combo / 10) + ')';
      ctx.font = 'bold 20px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('COMBO ×' + combo, WIDTH / 2, 40);
    }

    // Level-start layout callout, fading out
    if (layoutFlashUntil > performance.now() && running && !gameOver) {
      ctx.globalAlpha = Math.min(1, (layoutFlashUntil - performance.now()) / 600);
      ctx.fillStyle = '#7D8590';
      ctx.font = 'bold 13px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('LEVEL ' + level + ' · ' + layoutName, WIDTH / 2, GRID_TOP - 14);
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }

    // idle / launch prompt
    if (running && !launched && !gameOver) {
      ctx.fillStyle = '#E6EDF3';
      ctx.font = '16px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Move to aim · Click, tap or Space to launch', WIDTH / 2, HEIGHT - 70);
    } else if (running && !gameOver && balls.some(b => b.stuck != null)) {
      // The sticky paddle catches the ball and holds it until you release it
      // with the same click, tap, or Space that launches. The launch prompt
      // above is gated on `!launched`, so once a run is under way a caught
      // ball otherwise reads as the game having frozen.
      ctx.fillStyle = '#E6EDF3';
      ctx.font = '16px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⊙ Caught · Move to aim · Click, tap or Space to release', WIDTH / 2, HEIGHT - 70);
    }
    if (paused && running && !gameOver) {
      ctx.fillStyle = 'rgba(13,17,23,0.55)';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = '#E6EDF3';
      ctx.font = '600 28px Outfit, Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused', WIDTH / 2, HEIGHT / 2 - 8);
      ctx.font = '15px Inter, sans-serif';
      ctx.fillStyle = '#9aa4b2';
      ctx.fillText('Esc or P to resume', WIDTH / 2, HEIGHT / 2 + 22);
      ctx.textAlign = 'left';
    }
    if (!running && !gameOver) {
      ctx.fillStyle = 'rgba(13,17,23,0.72)';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = '#E6EDF3';
      ctx.font = 'bold 22px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('NEON BREAKER', WIDTH / 2, HEIGHT / 2 - 14);
      ctx.font = '13px Inter, sans-serif';
      ctx.fillStyle = '#7D8590';
      ctx.fillText('Move the paddle · catch power-ups · clear the bricks', WIDTH / 2, HEIGHT / 2 + 14);
      ctx.fillText('Click, Space, or tap to start', WIDTH / 2, HEIGHT / 2 + 36);
    }
    ctx.textAlign = 'left';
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

  function syncPause() {
    const btn = document.getElementById('breakout-pause');
    if (btn) btn.textContent = paused ? 'Resume' : 'Pause';
    paintNext();
  }

  function togglePause() {
    if (!running || gameOver) return;
    paused = !paused;
    syncPause();
  }

  function destroy() {
    loop.stop();
    // Shell re-inits a view only once and won't redraw on return — paint the
    // idle start screen now so returning doesn't show a frozen frame.
    running = false; gameOver = false; paused = false;
    syncPause();
    const ov = document.getElementById('breakout-overlay'); if (ov) ov.style.display = 'none';
    draw();
  }

  return {
    init, start, destroy, togglePause,
    rules: {
      serveSpeed, paddleAim, reflectBrick, pointerXFrom, settlePaddle,
      ballR: BALL_R, brickW: BRICK_W, brickH: BRICK_H, speedMax: BALL_SPEED_MAX,
      lensBrick, lensNote, lens: LENS,
    },
  };
})();
