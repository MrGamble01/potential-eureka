/* ============================================
   SNAKE — Classic arcade game
   ============================================ */

const SnakeGame = (() => {
  const GRID = 20;          // grid cell size in pixels
  const COLS = 30;
  const ROWS = 20;
  const WIDTH = COLS * GRID;
  const HEIGHT = ROWS * GRID;

  let canvas, ctx;
  let snake, direction, nextDirection;
  let food, bonusFood, score, highScore, speed;
  let foodCount, wallWrap;
  // P8: base tick pace, persisted. Classic is the original 120ms feel.
  const PACES = { chill: 150, classic: 120, blitz: 92 };
  const PACE_ORDER = ['chill', 'classic', 'blitz'];
  let pace = 'classic';
  try { if (PACES[localStorage.getItem('snake-pace')]) pace = localStorage.getItem('snake-pace'); } catch {}
  const MOTH_KEY = 'snake-moth';
  const MOTH_ORDER = ['quiet', 'fair', 'sharp'];
  let mothTier = 'fair';
  try {
    const saved = localStorage.getItem(MOTH_KEY);
    if (MOTH_ORDER.includes(saved)) mothTier = saved;
  } catch {}
  let walls = [];                     // rock cells added as levels climb
  let gameLoop, running, gameOver, paused;
  let particles = [];
  const sfx = Utils.sfx;

  // Daily-challenge plumbing (SITE-3): layout randomness (food, walls,
  // bonus food) draws from the seeded daily stream during a daily run and
  // from Math.random otherwise. Cosmetic particles never touch it.
  let dailyRun = false;
  function drand() { return (typeof Daily !== 'undefined') ? Daily.rand('snake') : Math.random(); }

  // Power-ups (P4): one on the board at a time, rare and short-lived.
  //   🟨 gold  — double points for 15s
  //   👻 ghost — pass through your own tail for 8s
  //   🐌 slow  — knocks 30ms back onto the tick (relief valve)
  // Spawn cadence is deterministic (every 7th food, offset 3) so daily
  // runs stay shared-fate; only the position draws from the seeded stream.
  let powerUp = null, goldUntil = 0, ghostUntil = 0;
  const POWER_KINDS = [
    { kind: 'gold',  color: '#F7C948' },
    { kind: 'ghost', color: '#a78bfa' },
    { kind: 'slow',  color: '#3FB950' },
  ];

  function init() {
    canvas = document.getElementById('snake-canvas');
    if (!canvas) return;
    // Size the backing store to CSS px * devicePixelRatio so the board is
    // crisp on retina/phone screens; game logic still works in WIDTH/HEIGHT
    // (CSS/logical) coordinates via the scaled context transform.
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = WIDTH * dpr;
    canvas.height = HEIGHT * dpr;
    canvas.style.width = WIDTH + 'px';
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    highScore = Utils.highScore.load('snake-high');
    snake = [];
    running = false;
    gameOver = false;
    paused = false;
    foodCount = 0;
    bonusFood = null;
    wallWrap = false;
    paceBtn();
    syncMothBtn();
    updateInfo();
    draw();

    document.addEventListener('keydown', Utils.whenViewActive('view-snake', handleKey));

    // Tap the game-over overlay to restart (it covers the canvas)
    const overlayEl = document.getElementById('snake-overlay');
    if (overlayEl) overlayEl.addEventListener('click', () => { if (gameOver) start(); });

    // Mobile swipe support
    let touchStartX, touchStartY;
    canvas.addEventListener('touchstart', e => {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    });
    canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    canvas.addEventListener('touchend', e => {
      if (!running && !gameOver) { start(); return; }
      if (gameOver) { start(); return; }
      if (paused) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 30) setDir(1, 0);
        else if (dx < -30) setDir(-1, 0);
      } else {
        if (dy > 30) setDir(0, 1);
        else if (dy < -30) setDir(0, -1);
      }
    });
  }

  function setDir(dx, dy) {
    if (dx === 1 && direction.x !== -1) nextDirection = { x: 1, y: 0 };
    else if (dx === -1 && direction.x !== 1) nextDirection = { x: -1, y: 0 };
    else if (dy === 1 && direction.y !== -1) nextDirection = { x: 0, y: 1 };
    else if (dy === -1 && direction.y !== 1) nextDirection = { x: 0, y: -1 };
  }

  function handleKey(e) {
    if (!running && !gameOver && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'w', 'W', 'a', 'A', 's', 'S', 'd', 'D'].includes(e.key)) {
      e.preventDefault();
      start();
      return;
    }
    switch (e.key) {
      case 'ArrowUp':    case 'w': case 'W': if (!paused) setDir(0, -1); e.preventDefault(); break;
      case 'ArrowDown':  case 's': case 'S': if (!paused) setDir(0, 1);  e.preventDefault(); break;
      case 'ArrowLeft':  case 'a': case 'A': if (!paused) setDir(-1, 0); e.preventDefault(); break;
      case 'ArrowRight': case 'd': case 'D': if (!paused) setDir(1, 0);  e.preventDefault(); break;
      case ' ':
        if (gameOver) start();
        e.preventDefault();
        break;
      case 'p': case 'P':
        togglePause();
        e.preventDefault();
        break;
    }
  }

  // Buffs are stamped on the play clock. Pause used to leave them on
  // the wall clock, so a ghost or a gold apple could expire while the
  // snake stood still. The play clock stops at the pause and catches
  // up by the time spent away.
  let clockOffset = 0;
  let pauseStamp = 0;

  function playClock(wall, isPaused, stamp, offset) {
    const base = Number.isFinite(offset) ? offset : 0;
    if (isPaused && Number.isFinite(stamp)) return stamp - base;
    const now = Number.isFinite(wall) ? wall : 0;
    return now - base;
  }

  function resumeOffset(offset, wall, stamp) {
    const base = Number.isFinite(offset) ? offset : 0;
    if (!Number.isFinite(stamp) || !Number.isFinite(wall) || wall <= stamp) return base;
    return base + (wall - stamp);
  }

  function gameNow() {
    return playClock(Date.now(), paused, pauseStamp, clockOffset);
  }

  // Freezes the tick loop in place; direction changes are ignored while
  // paused so a queued turn can't land the instant play resumes.
  function togglePause() {
    if (!running || gameOver) return;
    if (!paused) {
      paused = true;
      pauseStamp = Date.now();
      clearInterval(gameLoop);
    } else {
      clockOffset = resumeOffset(clockOffset, Date.now(), pauseStamp);
      pauseStamp = 0;
      paused = false;
      gameLoop = setInterval(tick, speed);
    }
    draw();
  }

  function start() {
    snake = [{ x: Math.floor(COLS / 2), y: Math.floor(ROWS / 2) }];
    direction = { x: 1, y: 0 };
    nextDirection = { x: 1, y: 0 };
    score = 0;
    foodCount = 0;
    bonusFood = null;
    powerUp = null; goldUntil = 0; ghostUntil = 0;
    walls = [];
    particles = [];
    gameOver = false;
    running = true;
    paused = false;
    clockOffset = 0;
    pauseStamp = 0;
    dailyRun = (typeof Daily !== 'undefined') && Daily.begin('snake');
    // Daily runs always play Classic pace: a shared-fate board isn't
    // comparable if one player crawled it on Chill.
    speed = dailyRun ? PACES.classic : PACES[pace];
    spawnFood();
    sfx('start');
    updateInfo();

    const overlay = document.getElementById('snake-overlay');
    if (overlay) overlay.style.display = 'none';

    clearInterval(gameLoop);
    gameLoop = setInterval(tick, speed);
  }

  // Random tries first (so a daily run spends the same draws it used to),
  // then a scan. Giving up is null — the old food loop never gave up, so a
  // full board froze the tab inside the tick.
  function findOpenCell(cols, rows, blocked, rand) {
    const tries = Math.max(0, cols * rows);
    for (let i = 0; i < tries; i++) {
      const x = Math.floor(rand() * cols);
      const y = Math.floor(rand() * rows);
      if (!blocked(x, y)) return { x, y };
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (!blocked(x, y)) return { x, y };
      }
    }
    return null;
  }

  // A pickup that is still blocked after its tries is not placed. The old
  // loop exited at the cap and dropped the bonus on the last blocked cell.
  function placePickup(cols, rows, blocked, rand, limit) {
    const cap = limit == null ? 100 : limit;
    for (let i = 0; i < cap; i++) {
      const x = Math.floor(rand() * cols);
      const y = Math.floor(rand() * rows);
      if (!blocked(x, y)) return { x, y };
    }
    return null;
  }

  function cellBlocked(x, y) {
    return snake.some(s => s.x === x && s.y === y) ||
      walls.some(w => w.x === x && w.y === y) ||
      (food && food.x === x && food.y === y) ||
      (bonusFood && bonusFood.x === x && bonusFood.y === y) ||
      (powerUp && powerUp.x === x && powerUp.y === y);
  }

  function spawnFood() {
    const cell = findOpenCell(COLS, ROWS, (x, y) =>
      snake.some(s => s.x === x && s.y === y) || walls.some(w => w.x === x && w.y === y), drand);
    if (!cell) { endGame(); return; }
    food = cell;
  }

  // Each level past the first drops a short rock wall onto the board — the
  // real payoff for "levels" beyond a faster tick. Placement keeps clear of
  // the head (so a wall can't materialize in your path), the snake, food,
  // and other walls; the board stops gaining rocks once it's busy enough.
  function addWallSegment() {
    if (walls.length >= 36) return;
    for (let tries = 0; tries < 60; tries++) {
      const horiz = drand() < 0.5;
      const len = 2 + Math.floor(drand() * 3);
      const x0 = 2 + Math.floor(drand() * (COLS - len - 4));
      const y0 = 2 + Math.floor(drand() * (ROWS - len - 4));
      const cells = [];
      for (let i = 0; i < len; i++) cells.push({ x: x0 + (horiz ? i : 0), y: y0 + (horiz ? 0 : i) });
      const head = snake[0];
      const bad = cells.some(c =>
        Math.abs(c.x - head.x) + Math.abs(c.y - head.y) < 6 ||
        snake.some(s => s.x === c.x && s.y === c.y) ||
        walls.some(w => Math.abs(w.x - c.x) <= 1 && Math.abs(w.y - c.y) <= 1) ||
        (food && c.x === food.x && c.y === food.y) ||
        (bonusFood && c.x === bonusFood.x && c.y === bonusFood.y));
      if (bad) continue;
      const born = gameNow();
      walls.push(...cells.map(c => ({ ...c, born })));
      return;
    }
  }

  function spawnBonusFood() {
    const pos = placePickup(COLS, ROWS, cellBlocked, drand, 100);
    if (!pos) { bonusFood = null; return; }
    bonusFood = { ...pos, expireAt: gameNow() + 5000 };
  }

  function spawnPowerUp() {
    const pos = placePickup(COLS, ROWS, cellBlocked, drand, 100);
    if (!pos) { powerUp = null; return; }
    const def = POWER_KINDS[Math.floor(drand() * POWER_KINDS.length)];
    powerUp = { ...pos, ...def, expireAt: gameNow() + 8000 };
  }

  function levelFor(foods) { return Math.floor(foods / 3) + 1; }

  function getLevel() {
    return levelFor(foodCount);
  }

  function toggleWallWrap() {
    wallWrap = !wallWrap;
    const btn = document.getElementById('snake-wrap-btn');
    if (btn) {
      btn.textContent = `Wrap: ${wallWrap ? 'ON' : 'OFF'}`;
      btn.style.borderColor = wallWrap ? '#3FB950' : '';
      btn.style.color = wallWrap ? '#3FB950' : '';
    }
  }

  function nextCell(x, y, dir, cols, rows, wrap) {
    let nx = x + dir.x;
    let ny = y + dir.y;
    if (wrap) {
      nx = (nx + cols) % cols;
      ny = (ny + rows) % rows;
      return { x: nx, y: ny, dead: false };
    }
    if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) return { x: nx, y: ny, dead: true };
    return { x: nx, y: ny, dead: false };
  }

  // The tail cell is free unless this tick grows the snake. Entering that
  // cell on a non-eating move is the tail vacating, not a crash. `tail` is
  // the same object as the last body segment, so the check is by identity.
  function hitsSelf(body, x, y, willEat) {
    const tail = body[body.length - 1];
    for (let i = 0; i < body.length; i++) {
      const s = body[i];
      if (s.x === x && s.y === y && (willEat || s !== tail)) return true;
    }
    return false;
  }

  function mothLook(body, dir, food, cols, rows, wrap, walls, tier) {
    if (!body || !body.length || !dir) return null;
    const head = body[0];
    const names = { '1,0': 'right', '-1,0': 'left', '0,1': 'down', '0,-1': 'up' };
    const options = [];
    for (const d of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      if (d.x === -dir.x && d.y === -dir.y) continue;
      const step = nextCell(head.x, head.y, d, cols, rows, wrap);
      if (step.dead) continue;
      if (hitsSelf(body, step.x, step.y, false)) continue;
      if (walls && walls.some(w => w.x === step.x && w.y === step.y)) continue;
      const dist = food ? Math.abs(step.x - food.x) + Math.abs(step.y - food.y) : 0;
      options.push({ x: step.x, y: step.y, name: names[d.x + ',' + d.y], dist, dx: d.x, dy: d.y });
    }
    if (!options.length) return null;
    options.sort((a, b) => a.dist - b.dist || a.name.localeCompare(b.name));
    const straight = options.find(o => o.dx === dir.x && o.dy === dir.y);
    const best = options[0].dist;
    const worse = options.filter(o => o.dist > best);
    let pick = null;
    if (tier === 'quiet') {
      if (straight) return null;
      pick = worse.length ? worse[worse.length - 1] : options[options.length - 1];
    } else if (tier === 'sharp') {
      pick = worse.length ? worse[0] : options[0];
    } else {
      pick = worse.length ? worse[Math.floor(worse.length / 2)] : options[0];
    }
    return { x: pick.x, y: pick.y, name: pick.name, dist: pick.dist, best };
  }

  function mothWords(pick) {
    if (!running || !pick) return '';
    if (mothTier === 'quiet') return 'Moth: ' + pick.name + ' is the long way out.';
    if (mothTier === 'sharp') return 'Moth: ' + pick.name + ' is safe, and not the shortest.';
    return 'Moth: ' + pick.name + ' keeps you alive.';
  }

  function syncMothBtn() {
    const btn = document.getElementById('snake-moth');
    if (!btn) return;
    btn.textContent = 'Moth: ' + mothTier.charAt(0).toUpperCase() + mothTier.slice(1);
  }

  function cycleMoth() {
    mothTier = MOTH_ORDER[(MOTH_ORDER.indexOf(mothTier) + 1) % MOTH_ORDER.length];
    try { localStorage.setItem(MOTH_KEY, mothTier); } catch {}
    syncMothBtn();
    draw();
  }

  function tick() {
    if (window.EurekaFocus && window.EurekaFocus.held()) return;
    direction = { ...nextDirection };
    const stepped = nextCell(snake[0].x, snake[0].y, direction, COLS, ROWS, wallWrap);
    if (stepped.dead) return endGame();
    const head = { x: stepped.x, y: stepped.y };

    // Rocks are solid even with wrap on.
    if (walls.some(w => w.x === head.x && w.y === head.y)) return endGame();

    // Self collision — the tail cell is excluded unless the snake is eating
    // this tick, because a non-growing snake vacates its tail as the head
    // moves; killing the player for entering that cell would be unfair.
    const willEat = (head.x === food.x && head.y === food.y) ||
      (bonusFood && gameNow() <= bonusFood.expireAt &&
       head.x === bonusFood.x && head.y === bonusFood.y) ||
      (powerUp && gameNow() <= powerUp.expireAt &&
       head.x === powerUp.x && head.y === powerUp.y);
    const ghosting = gameNow() < ghostUntil;   // 👻: your own tail is vapor
    if (!ghosting && hitsSelf(snake, head.x, head.y, willEat)) {
      return endGame();
    }

    snake.unshift(head);

    // Expire bonus food
    if (bonusFood && gameNow() > bonusFood.expireAt) {
      bonusFood = null;
    }
    if (powerUp && gameNow() > powerUp.expireAt) powerUp = null;

    let ate = false;

    // Eat regular food
    if (head.x === food.x && head.y === food.y) {
      ate = true;
      score += gameNow() < goldUntil ? 20 : 10;   // 🟨 doubles the take
      const prevLevel = getLevel();
      foodCount++;
      if (getLevel() > prevLevel && getLevel() >= 2) { addWallSegment(); sfx('lock'); }
      sfx('eat');
      spawnBurst(head.x, head.y, '#F778BA');
      highScore = Utils.highScore.save('snake-high', score, highScore);
      spawnFood();
      if (gameOver) return;
      // Spawn bonus food every 5 regular foods
      if (foodCount % 5 === 0) spawnBonusFood();
      // Power-up every 7th food (offset so it never collides with bonus)
      if (foodCount % 7 === 3 && !powerUp) spawnPowerUp();
      // Speed up slightly
      if (speed > 60) {
        speed -= 2;
        clearInterval(gameLoop);
        gameLoop = setInterval(tick, speed);
      }
    } else if (bonusFood && head.x === bonusFood.x && head.y === bonusFood.y) {
      // Eat bonus food (snake also grows)
      ate = true;
      score += gameNow() < goldUntil ? 100 : 50;
      bonusFood = null;
      sfx('bonus');
      spawnBurst(head.x, head.y, '#F7C948');
      highScore = Utils.highScore.save('snake-high', score, highScore);
    } else if (powerUp && head.x === powerUp.x && head.y === powerUp.y) {
      ate = true;
      if (powerUp.kind === 'gold') goldUntil = gameNow() + 15000;
      else if (powerUp.kind === 'ghost') ghostUntil = gameNow() + 8000;
      else if (powerUp.kind === 'slow' && speed < 140) {
        speed = Math.min(140, speed + 30);
        clearInterval(gameLoop);
        gameLoop = setInterval(tick, speed);
      }
      spawnBurst(head.x, head.y, powerUp.color);
      if (typeof SFX !== 'undefined' && SFX.note) SFX.note(880, 0.15);
      powerUp = null;
    }

    if (!ate) snake.pop();

    // Particles from eaten food (advance per tick, in-style with the loop)
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx; p.y += p.vy; p.life -= 1;
      if (p.life <= 0) particles.splice(i, 1);
    }

    updateInfo();
    draw();
  }

  function spawnBurst(cx, cy, color) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 4;
      particles.push({
        x: cx * GRID + GRID / 2, y: cy * GRID + GRID / 2,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 4 + Math.random() * 4, color,
      });
    }
  }

  function endGame() {
    running = false;
    gameOver = true;
    bonusFood = null;
    sfx('die');
    Effects.shakeCanvas(canvas, 8, 300);
    clearInterval(gameLoop);

    const lines = [`Score: ${score} &nbsp;·&nbsp; Level: ${getLevel()}`];
    if (dailyRun && typeof Daily !== 'undefined') lines.push(Daily.result('snake', score));
    Utils.showGameOver('snake-overlay', {
      lines,
      hint: 'Press SPACE or tap to restart',
    });
  }

  function updateInfo() {
    const scoreEl = document.getElementById('snake-score');
    const highEl = document.getElementById('snake-high');
    const levelEl = document.getElementById('snake-level');
    if (scoreEl) scoreEl.textContent = score || 0;
    if (highEl) highEl.textContent = highScore;
    if (levelEl) levelEl.textContent = getLevel();
  }

  function draw() {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    if (dailyRun) {
      ctx.fillStyle = '#F7C948';
      ctx.font = 'bold 11px Inter, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('📅 DAILY', WIDTH - 8, 16);
      ctx.textAlign = 'left';
    }

    // Grid lines (subtle)
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 0.5;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath(); ctx.moveTo(x * GRID, 0); ctx.lineTo(x * GRID, HEIGHT); ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath(); ctx.moveTo(0, y * GRID); ctx.lineTo(WIDTH, y * GRID); ctx.stroke();
    }

    // Rock walls (fade in when they appear so they never blindside you)
    for (const w of walls) {
      const a = Math.min(1, (gameNow() - w.born) / 500);
      ctx.globalAlpha = 0.35 + 0.65 * a;
      ctx.fillStyle = '#8B949E';
      ctx.fillRect(w.x * GRID + 1, w.y * GRID + 1, GRID - 2, GRID - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(w.x * GRID + 1, w.y * GRID + 1, GRID - 2, 3);
    }
    ctx.globalAlpha = 1;

    // Snake (translucent while ghosting — the tail is vapor)
    if (gameNow() < ghostUntil) ctx.globalAlpha = 0.55;
    snake.forEach((seg, i) => {
      const brightness = 1 - (i / snake.length) * 0.5;
      if (i === 0) {
        ctx.fillStyle = '#6C63FF';
        ctx.shadowColor = '#6C63FF';
        ctx.shadowBlur = 8;
      } else {
        ctx.fillStyle = `rgba(108, 99, 255, ${brightness})`;
        ctx.shadowBlur = 0;
      }
      ctx.fillRect(seg.x * GRID + 1, seg.y * GRID + 1, GRID - 2, GRID - 2);
    });
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;

    if (running && !gameOver && !paused && snake.length) {
      const mark = mothLook(snake, direction, food, COLS, ROWS, wallWrap, walls, mothTier);
      const line = document.getElementById('snake-moth-line');
      if (line) {
        const text = mothWords(mark);
        if (line.textContent !== text) line.textContent = text;
        line.hidden = !text;
      }
      if (mark) {
        ctx.strokeStyle = '#7ee0ff';
        ctx.lineWidth = 2;
        ctx.strokeRect(mark.x * GRID + 2, mark.y * GRID + 2, GRID - 4, GRID - 4);
      }
    }

    // Regular food
    if (food) {
      ctx.fillStyle = '#F778BA';
      ctx.shadowColor = '#F778BA';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(food.x * GRID + GRID / 2, food.y * GRID + GRID / 2, GRID / 2 - 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Power-up (pulsing ring so it reads as special, fading near expiry)
    if (powerUp) {
      const left = powerUp.expireAt - gameNow();
      ctx.globalAlpha = left < 1500 ? Math.max(0.15, left / 1500) : 1;
      const cx = powerUp.x * GRID + GRID / 2, cy = powerUp.y * GRID + GRID / 2;
      ctx.fillStyle = powerUp.color;
      ctx.shadowColor = powerUp.color; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(cx, cy, GRID / 2 - 3, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = powerUp.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, GRID / 2 + 1 + Math.sin(gameNow() / 150) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Active effect badges
    {
      let bx = 8;
      const badge = (txt, color) => {
        ctx.fillStyle = color;
        ctx.font = 'bold 11px Inter, sans-serif';
        ctx.fillText(txt, bx, 16);
        bx += ctx.measureText(txt).width + 12;
      };
      if (gameNow() < goldUntil) badge(`🟨 2× ${Math.ceil((goldUntil - gameNow()) / 1000)}s`, '#F7C948');
      if (gameNow() < ghostUntil) badge(`👻 ${Math.ceil((ghostUntil - gameNow()) / 1000)}s`, '#a78bfa');
    }

    // Food-burst particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 6));
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // Bonus food — gold, pulsing, fades out in last 1.5s
    if (bonusFood) {
      const timeLeft = bonusFood.expireAt - gameNow();
      const alpha = timeLeft < 1500 ? timeLeft / 1500 : 1;
      const pulse = Math.sin(gameNow() / 120) * 1.5;
      ctx.fillStyle = `rgba(247, 201, 72, ${alpha})`;
      ctx.shadowColor = '#F7C948';
      ctx.shadowBlur = 14 + pulse;
      ctx.beginPath();
      ctx.arc(
        bonusFood.x * GRID + GRID / 2,
        bonusFood.y * GRID + GRID / 2,
        GRID / 2 - 1 + pulse,
        0, Math.PI * 2
      );
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Paused overlay
    if (paused) {
      ctx.fillStyle = 'rgba(13, 17, 23, 0.7)';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = '#E6EDF3';
      ctx.font = 'bold 24px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', WIDTH / 2, HEIGHT / 2);
      ctx.font = '12px Inter, sans-serif';
      ctx.fillStyle = '#7D8590';
      ctx.fillText('Press P to resume', WIDTH / 2, HEIGHT / 2 + 24);
      ctx.textAlign = 'left';
    }

    // Start prompt
    if (!running && !gameOver) {
      ctx.fillStyle = 'rgba(13, 17, 23, 0.7)';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = '#E6EDF3';
      ctx.font = '20px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Press any arrow key or tap to start', WIDTH / 2, HEIGHT / 2);
      ctx.font = '12px Inter, sans-serif';
      ctx.fillStyle = '#7D8590';
      ctx.fillText('WASD / Arrow Keys — or swipe to steer', WIDTH / 2, HEIGHT / 2 + 24);
      ctx.textAlign = 'left';
    }
  }

  function destroy() {
    clearInterval(gameLoop);
    dailyRun = false;
    if (typeof Daily !== 'undefined') Daily.disarm('snake');
    // Shell re-inits a view only once and won't redraw on return — paint the
    // idle start screen now so returning doesn't show a frozen frame.
    running = false; gameOver = false; paused = false;
    const ov = document.getElementById('snake-overlay'); if (ov) ov.style.display = 'none';
    draw();
  }

  function paceBtn() {
    const btn = document.getElementById('snake-pace-btn');
    if (!btn) return;
    btn.textContent = 'Pace: ' + pace.toUpperCase();
    const col = pace === 'blitz' ? '#F85149' : pace === 'chill' ? '#58A6FF' : '';
    btn.style.borderColor = col;
    btn.style.color = col;
  }
  function cyclePace() {
    pace = PACE_ORDER[(PACE_ORDER.indexOf(pace) + 1) % PACE_ORDER.length];
    try { localStorage.setItem('snake-pace', pace); } catch {}
    paceBtn();
    // Mid-run (non-daily), retime the loop in place so the pick is felt
    // immediately; power-up slow relief still layers on top next spawn.
    if (running && !gameOver && !dailyRun) {
      speed = PACES[pace];
      clearInterval(gameLoop);
      gameLoop = setInterval(tick, speed);
    }
  }

  return {
    init, start, destroy, toggleWallWrap, cyclePace, togglePause, cycleMoth,
    rules: { cols: COLS, rows: ROWS, nextCell, hitsSelf, levelFor, findOpenCell, placePickup, playClock, resumeOffset, mothLook },
  };
})();
