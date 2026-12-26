/* ============================================
   VECTOR STORM — an asteroids-style vector shooter.
   Rotating/thrusting ship with momentum and screen
   wrap, bullets, jagged asteroids that split when
   shot, particle explosions, waves, lives with an
   invulnerable respawn. Keyboard + on-screen touch.
   ============================================ */

const AsteroidsGame = (() => {
  const WIDTH = 720, HEIGHT = 520;
  const SHIP_R = 12;
  const TURN = 0.075, THRUST = 0.13, DRAG = 0.992, MAX_SPEED = 7;
  const BULLET_SPEED = 8, BULLET_LIFE = 52, FIRE_COOLDOWN = 10;
  const SIZES = { 3: 42, 2: 26, 1: 14 };       // radius by tier
  const SCORES = { 3: 20, 2: 50, 1: 100 };

  let canvas, ctx;
  let ship, bullets, rocks, particles;
  let score, high, lives, wave, fireTimer, invuln;
  let running, gameOver, paused;
  let nextLifeAt, lifeFlashUntil = 0, thrustSoundAt = 0;
  let ufo, ufoShots, ufoTimer;                 // hunting saucer + its shots
  let hyperCd = 0;                             // P6: hyperspace cooldown (frames)
  let wingLevel = 'fair';
  let wingCd = 0;
  let wingShots = [];
  // Pike rides the wing and only breaks pebbles that get close.
  // Big rocks and the saucer stay the player's. No score for his kills.
  const WING = {
    quiet: { id: 'quiet', radius: 78, cooldown: 95, spread: 0.5 },
    fair: { id: 'fair', radius: 120, cooldown: 55, spread: 0.18 },
    sharp: { id: 'sharp', radius: 155, cooldown: 32, spread: 0.05 },
  };

  function wingmanPose(ship) {
    const back = ship.a + Math.PI;
    const side = ship.a + Math.PI / 2;
    return {
      x: ship.x + Math.cos(back) * 26 + Math.cos(side) * 16,
      y: ship.y + Math.sin(back) * 26 + Math.sin(side) * 16,
      a: ship.a,
    };
  }

  function wingmanTarget(ship, rocks, levelId) {
    const level = WING[levelId] || WING.fair;
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < rocks.length; i++) {
      const rock = rocks[i];
      if (!rock || rock.tier !== 1) continue;
      const dist = Math.hypot(rock.x - ship.x, rock.y - ship.y);
      if (dist <= level.radius && dist < bestD) {
        best = { index: i, x: rock.x, y: rock.y, dist };
        bestD = dist;
      }
    }
    return best;
  }

  function loadWing() {
    try {
      const saved = localStorage.getItem('asteroids-wing');
      if (saved === 'quiet' || saved === 'fair' || saved === 'sharp') return saved;
    } catch (e) { /* private mode */ }
    return 'fair';
  }

  function setWing(levelId) {
    if (!WING[levelId]) return;
    wingLevel = levelId;
    try { localStorage.setItem('asteroids-wing', levelId); } catch (e) { /* private mode */ }
    const sel = document.getElementById('asteroids-wing');
    if (sel && sel.value !== levelId) sel.value = levelId;
    updateInfo();
  }
  const HYPER_CD = 300;                        // ~5s between jumps
  const keys = { left: false, right: false, thrust: false };

  const loop = Utils.gameLoop(dt => {
    if (running && !gameOver && !paused) update(dt);
    draw();
  });

  function init() {
    canvas = document.getElementById('asteroids-canvas');
    if (!canvas) return;
    // Size the backing store to CSS px * devicePixelRatio for crisp HiDPI
    // rendering; game logic keeps using WIDTH/HEIGHT (CSS/logical) coords.
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = WIDTH * dpr; canvas.height = HEIGHT * dpr;
    canvas.style.width = WIDTH + 'px';
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    high = Utils.highScore.load('asteroids-high');
    wingLevel = loadWing();
    const wingSel = document.getElementById('asteroids-wing');
    if (wingSel) {
      wingSel.value = wingLevel;
      if (!wingSel.dataset.bound) {
        wingSel.dataset.bound = '1';
        wingSel.addEventListener('change', () => setWing(wingSel.value));
      }
    }
    resetGame(false);

    document.addEventListener('keydown', Utils.whenViewActive('view-asteroids', onKeyDown));
    // AST-1: keyup is deliberately NOT gated on the active view — a release is
    // the end of a command, not one that needs permission — but the release
    // that never arrives at all is a lost window focus. Alt-tab mid-turn and
    // the keyup lands in the other window: the ship kept spinning and the
    // engine kept burning until you came back. Same guard as PONG-1.
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    // On-screen controls (mobile) — wired by index after render
    bindTouchButtons();
    canvas.addEventListener('touchstart', e => {
      if (!running || gameOver) start(); else if (paused) togglePause();
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (!running || gameOver) start();
      else if (paused) togglePause();
      else fire();
    });
    // The game-over card covers the canvas, so the pointerdown above never
    // hears a click on the card. The hint tells you to tap; the card has to.
    const ov = document.getElementById('asteroids-overlay');
    if (ov && !ov.dataset.bound) {
      ov.dataset.bound = '1';
      ov.addEventListener('click', () => { if (!running || gameOver) start(); });
    }
    updateInfo();
    draw();
  }

  function onKeyDown(e) {
    switch (e.key) {
      case 'ArrowLeft': case 'a': keys.left = true; e.preventDefault(); break;
      case 'ArrowRight': case 'd': keys.right = true; e.preventDefault(); break;
      case 'ArrowUp': case 'w': keys.thrust = true; e.preventDefault(); break;
      case ' ': if (!running || gameOver) start(); else if (!paused) fire(); e.preventDefault(); break;
      case 'h': case 'H': if (!paused) hyperspace(); e.preventDefault(); break;
      case 'p': case 'P': case 'Escape': togglePause(); e.preventDefault(); break;
      case 'r': case 'R': start(); e.preventDefault(); break;
    }
  }

  // P6: hyperspace — emergency teleport with a cooldown. Tries hard to
  // land clear of rocks, but after 40 misses it takes the last roll: the
  // classic risk that made the button a last resort, not a dodge spam.
  // Deliberately Math.random even in daily runs — the jump is triggered at
  // an arbitrary wall-clock moment, so seeding it can't stay in sync and
  // would desync the rock stream instead.
  function hyperspace() {
    if (!running || gameOver || paused || hyperCd > 0) return;
    burst(ship.x, ship.y, 2, '#A371F7');
    let x = ship.x, y = ship.y;
    for (let tries = 0; tries < 40; tries++) {
      x = 30 + Math.random() * (WIDTH - 60);
      y = 30 + Math.random() * (HEIGHT - 60);
      let clear = true;
      for (const r of rocks) {
        if (Math.hypot(x - r.x, y - r.y) < r.r + 70) { clear = false; break; }
      }
      if (clear && ufo && Math.hypot(x - ufo.x, y - ufo.y) < 90) clear = false;
      if (clear) break;
    }
    ship.x = x; ship.y = y;
    ship.vx = 0; ship.vy = 0;
    invuln = Math.max(invuln, 40);   // re-materialize blinking, briefly safe
    hyperCd = HYPER_CD;
    burst(x, y, 2, '#A371F7');
    if (typeof SFX !== 'undefined' && SFX.note) { SFX.note(880, 0.08); SFX.note(440, 0.12); }
  }
  function onKeyUp(e) {
    switch (e.key) {
      case 'ArrowLeft': case 'a': keys.left = false; break;
      case 'ArrowRight': case 'd': keys.right = false; break;
      case 'ArrowUp': case 'w': keys.thrust = false; break;
    }
  }

  function clearKeys() {
    keys.left = keys.right = keys.thrust = false;
  }

  // One tap on iPhone fires pointerdown and then touchstart. Pause has no
  // cooldown, so both events turned it on and straight back off. The second
  // event of that pair is ignored; a later tap still counts.
  const PRESS_PAIR_MS = 40;
  function takePress(kind, now, state) {
    if (kind !== 'pointerdown' && kind !== 'touchstart') return false;
    if (state && state.at != null && kind !== state.kind && now >= state.at && now - state.at < PRESS_PAIR_MS) return false;
    if (state) { state.kind = kind; state.at = now; }
    return true;
  }

  function bindTouchButtons() {
    const map = { 'ast-left': 'left', 'ast-right': 'right', 'ast-thrust': 'thrust' };
    Object.keys(map).forEach(id => {
      const el = document.getElementById(id);
      if (!el || el.dataset.bound) return;
      el.dataset.bound = '1';
      const set = v => e => { keys[map[id]] = v; e.preventDefault(); };
      el.addEventListener('touchstart', set(true), { passive: false });
      el.addEventListener('pointerdown', set(true));
      ['touchend', 'touchcancel', 'pointerup', 'pointerleave'].forEach(ev => el.addEventListener(ev, set(false)));
    });
    const fireBtn = document.getElementById('ast-fire');
    if (fireBtn && !fireBtn.dataset.bound) {
      fireBtn.dataset.bound = '1';
      const press = {};
      const f = e => {
        if (!takePress(e.type, performance.now(), press)) { e.preventDefault(); return; }
        if (!running || gameOver) start(); else if (!paused) fire();
        e.preventDefault();
      };
      fireBtn.addEventListener('touchstart', f, { passive: false });
      fireBtn.addEventListener('pointerdown', f);
    }
    const hyperBtn = document.getElementById('ast-hyper');
    if (hyperBtn && !hyperBtn.dataset.bound) {
      hyperBtn.dataset.bound = '1';
      const press = {};
      const h = e => {
        if (!takePress(e.type, performance.now(), press)) { e.preventDefault(); return; }
        if (!paused) hyperspace();
        e.preventDefault();
      };
      hyperBtn.addEventListener('touchstart', h, { passive: false });
      hyperBtn.addEventListener('pointerdown', h);
    }
    const pauseBtn = document.getElementById('ast-pause');
    if (pauseBtn && !pauseBtn.dataset.bound) {
      pauseBtn.dataset.bound = '1';
      const press = {};
      const p = e => {
        if (!takePress(e.type, performance.now(), press)) { e.preventDefault(); return; }
        togglePause();
        e.preventDefault();
      };
      pauseBtn.addEventListener('touchstart', p, { passive: false });
      pauseBtn.addEventListener('pointerdown', p);
    }
  }

  // Daily-challenge plumbing (SITE-3): rock spawns, kinematics and shapes
  // draw from the seeded daily stream — same opening field and same split
  // behaviour for everyone. UFO timing/aim and particles deliberately stay
  // on Math.random: their consumption count depends on wall-clock play,
  // and pulling them from the seeded stream would desync the rocks.
  let dailyRun = false;
  function drand() { return (typeof Daily !== 'undefined') ? Daily.rand('asteroids') : Math.random(); }

  function resetGame(startRun) {
    ship = { x: WIDTH / 2, y: HEIGHT / 2, a: -Math.PI / 2, vx: 0, vy: 0 };
    bullets = []; particles = [];
    score = 0; lives = 3; wave = 1; fireTimer = 0; invuln = 90;
    nextLifeAt = 10000; lifeFlashUntil = 0;
    ufo = null; ufoShots = []; ufoTimer = 1100 + Math.random() * 500;
    hyperCd = 0;
    wingShots = [];
    wingCd = 24;
    dailyRun = (typeof Daily !== 'undefined') && Daily.begin('asteroids');
    spawnWave();
    running = !!startRun; gameOver = false; paused = false;
    updateInfo();
  }

  function spawnWave() {
    rocks = [];
    const n = 3 + wave;
    for (let i = 0; i < n; i++) {
      // Spawn away from the ship's center so you aren't hit instantly.
      let x, y;
      do { x = drand() * WIDTH; y = drand() * HEIGHT; }
      while (Math.hypot(x - WIDTH / 2, y - HEIGHT / 2) < 140);
      rocks.push(makeRock(x, y, 3));
    }
  }

  function makeRock(x, y, tier) {
    const r = SIZES[tier];
    // Rocks drift a little faster on later waves (capped so it stays fair).
    const waveBoost = 1 + Math.min(wave - 1, 10) * 0.06;
    const speed = (0.6 + drand() * 1.1) * (4 - tier) * 0.6 * waveBoost;
    const ang = drand() * Math.PI * 2;
    const verts = 8 + Math.floor(drand() * 5);
    const shape = [];
    for (let i = 0; i < verts; i++) shape.push(0.7 + drand() * 0.5);
    return {
      x, y, tier, r,
      vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
      rot: (drand() - 0.5) * 0.04, a: 0, shape,
      hue: [190, 265, 330][tier - 1] || 200,
    };
  }

  function start() {
    resetGame(true);
    const ov = document.getElementById('asteroids-overlay');
    if (ov) ov.style.display = 'none';
    updatePauseBtn();
    loop.start();
  }

  function fire() {
    if (fireTimer > 0 || bullets.length > 6) return;
    fireTimer = FIRE_COOLDOWN;
    bullets.push({
      x: ship.x + Math.cos(ship.a) * SHIP_R,
      y: ship.y + Math.sin(ship.a) * SHIP_R,
      vx: Math.cos(ship.a) * BULLET_SPEED + ship.vx,
      vy: Math.sin(ship.a) * BULLET_SPEED + ship.vy,
      life: BULLET_LIFE,
    });
    sfx('move');
  }

  function togglePause() {
    if (!running || gameOver) return;
    paused = !paused;
    sfx(paused ? 'move' : 'rotate');
    updatePauseBtn();
  }

  function updatePauseBtn() {
    const btn = document.getElementById('asteroids-pause-btn');
    if (btn) btn.textContent = paused ? 'Resume' : 'Pause';
    const touchBtn = document.getElementById('ast-pause');
    if (touchBtn) touchBtn.textContent = paused ? '▶' : '❚❚';
    paintNext();
  }

  // One wrap, not modulo: a point just past an edge comes back in
  // from the other side, and a point already on the edge stays put.
  function wrapPoint(x, y, width, height) {
    let nx = x, ny = y;
    if (nx < 0) nx += width; else if (nx > width) nx -= width;
    if (ny < 0) ny += height; else if (ny > height) ny -= height;
    return { x: nx, y: ny };
  }

  function capVelocity(vx, vy, max) {
    const sp = Math.hypot(vx, vy);
    if (sp > max) {
      const scale = max / sp;
      return { vx: vx * scale, vy: vy * scale };
    }
    return { vx: vx, vy: vy };
  }

  function wrap(o) {
    const p = wrapPoint(o.x, o.y, WIDTH, HEIGHT);
    o.x = p.x;
    o.y = p.y;
  }

  function update(dt) {
    if (fireTimer > 0) fireTimer -= dt;
    if (invuln > 0) invuln -= dt;
    if (hyperCd > 0) hyperCd -= dt;

    if (keys.left) ship.a -= TURN * dt;
    if (keys.right) ship.a += TURN * dt;
    if (keys.thrust) {
      ship.vx += Math.cos(ship.a) * THRUST * dt;
      ship.vy += Math.sin(ship.a) * THRUST * dt;
      // Throttled so the whoosh repeats without stacking every frame.
      const tNow = performance.now();
      if (tNow - thrustSoundAt > 120) { thrustSoundAt = tNow; sfx('thrust'); }
      if (Math.random() < 0.5) particles.push({
        x: ship.x - Math.cos(ship.a) * SHIP_R, y: ship.y - Math.sin(ship.a) * SHIP_R,
        vx: -Math.cos(ship.a) * 2 + (Math.random() - 0.5), vy: -Math.sin(ship.a) * 2 + (Math.random() - 0.5),
        life: 12, color: '#F0883E',
      });
    }
    const capped = capVelocity(ship.vx, ship.vy, MAX_SPEED);
    ship.vx = capped.vx; ship.vy = capped.vy;
    ship.vx *= DRAG; ship.vy *= DRAG;
    ship.x += ship.vx * dt; ship.y += ship.vy * dt; wrap(ship);

    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; wrap(b);
      if (b.life <= 0) { bullets.splice(i, 1); continue; }
      if (ufo && Math.hypot(b.x - ufo.x, b.y - ufo.y) < 17) {
        bullets.splice(i, 1);
        destroyUfo();
        continue;
      }
      for (let j = rocks.length - 1; j >= 0; j--) {
        const r = rocks[j];
        if (Math.hypot(b.x - r.x, b.y - r.y) < r.r + 2.5) { // +bullet radius so grazing spikes still count
          bullets.splice(i, 1);
          destroyRock(j);
          break;
        }
      }
    }

    for (const r of rocks) { r.x += r.vx * dt; r.y += r.vy * dt; r.a += r.rot * dt; wrap(r); }

    // ---- UFO saucer: crosses the field hunting the player ----
    if (!ufo) {
      ufoTimer -= dt;
      if (ufoTimer <= 0) spawnUfo();
    } else {
      ufo.x += ufo.vx * dt;
      ufo.wob += dt * 0.045;
      ufo.y = ufo.baseY + Math.sin(ufo.wob) * 26;
      ufo.fireT -= dt;
      if (ufo.fireT <= 0) {
        ufo.fireT = ufo.fireEvery;
        // Aimed at the ship, with a spread that tightens on later waves.
        const aim = Math.atan2(ship.y - ufo.y, ship.x - ufo.x) + (Math.random() - 0.5) * ufo.spread;
        ufoShots.push({ x: ufo.x, y: ufo.y + 5, vx: Math.cos(aim) * 3.1, vy: Math.sin(aim) * 3.1, life: 200 });
        sfx('rotate');
      }
      if (ufo.x < -46 || ufo.x > WIDTH + 46) { ufo = null; ufoTimer = 1000 + Math.random() * 700; }
    }
    for (let i = ufoShots.length - 1; i >= 0; i--) {
      const s = ufoShots[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      if (s.life <= 0 || s.x < -10 || s.x > WIDTH + 10 || s.y < -10 || s.y > HEIGHT + 10) {
        ufoShots.splice(i, 1); continue;
      }
      if (invuln <= 0 && Math.hypot(ship.x - s.x, ship.y - s.y) < SHIP_R * 0.8 + 3) {
        ufoShots.splice(i, 1);
        loseLife();
      }
    }
    if (ufo && invuln <= 0 && Math.hypot(ship.x - ufo.x, ship.y - ufo.y) < 16 + SHIP_R * 0.7) loseLife();

    // ship vs rocks
    if (invuln <= 0) {
      for (const r of rocks) {
        if (Math.hypot(ship.x - r.x, ship.y - r.y) < r.r + SHIP_R * 0.7) { loseLife(); break; }
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    const pose = wingmanPose(ship);
    if (wingCd > 0) wingCd -= dt;
    else {
      const target = wingmanTarget(ship, rocks, wingLevel);
      if (target) {
        const level = WING[wingLevel] || WING.fair;
        const sign = (Math.round(ship.x + ship.y) % 2 === 0) ? 1 : -1;
        const aim = Math.atan2(target.y - pose.y, target.x - pose.x) + sign * level.spread;
        wingShots.push({
          x: pose.x, y: pose.y,
          vx: Math.cos(aim) * 6.4, vy: Math.sin(aim) * 6.4,
          life: 26,
        });
        wingCd = level.cooldown;
      }
    }
    for (let i = wingShots.length - 1; i >= 0; i--) {
      const b = wingShots[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; wrap(b);
      if (b.life <= 0) { wingShots.splice(i, 1); continue; }
      for (let j = rocks.length - 1; j >= 0; j--) {
        const r = rocks[j];
        if (Math.hypot(b.x - r.x, b.y - r.y) < r.r + 2.5) {
          wingShots.splice(i, 1);
          if (r.tier === 1) destroyRock(j, false);
          break;
        }
      }
    }

    if (rocks.length === 0) { wave++; sfx('clear'); invuln = Math.max(invuln, 60); spawnWave(); }
  }

  function destroyRock(j, credit) {
    const r = rocks[j];
    if (credit !== false) {
      score += SCORES[r.tier];
      high = Utils.highScore.save('asteroids-high', score, high);
      sfx(r.tier === 1 ? 'bonus' : 'eat');
      Effects.shakeCanvas(canvas, 1.5 + r.tier * 1.5, 90 + r.tier * 50);
      // Extra life every 10,000 points.
      if (score >= nextLifeAt) {
        nextLifeAt += 10000;
        lives++;
        sfx('bonus');
        lifeFlashUntil = performance.now() + 1400;
        burst(ship.x, ship.y, 2, '#3FB950');
      }
    }
    burst(r.x, r.y, r.tier, 'hsl(' + r.hue + ',80%,65%)');
    rocks.splice(j, 1);
    if (r.tier > 1) {
      for (let k = 0; k < 2; k++) rocks.push(makeRock(r.x, r.y, r.tier - 1));
    }
    updateInfo();
  }

  function spawnUfo() {
    const fromLeft = Math.random() < 0.5;
    ufo = {
      x: fromLeft ? -36 : WIDTH + 36,
      baseY: 50 + Math.random() * (HEIGHT - 130),
      y: 0, wob: Math.random() * 9,
      vx: (fromLeft ? 1 : -1) * (1.1 + Math.min(wave, 10) * 0.06),
      fireEvery: Math.max(70, 130 - wave * 5),
      fireT: 70,
      spread: Math.max(0.12, 0.65 - wave * 0.05),
    };
    ufo.y = ufo.baseY;
    sfx('bonus');
  }

  function destroyUfo() {
    score += 200 + wave * 25;
    high = Utils.highScore.save('asteroids-high', score, high);
    burst(ufo.x, ufo.y, 3, '#F778BA');
    sfx('clear');
    Effects.shakeCanvas(canvas, 6, 260);
    ufo = null;
    ufoTimer = 1100 + Math.random() * 800;
    updateInfo();
  }

  function burst(x, y, tier, color) {
    const n = 8 + tier * 4;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 3;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 16 + Math.random() * 16, color });
    }
  }

  function loseLife() {
    lives--;
    burst(ship.x, ship.y, 3, '#22d3ee');
    sfx('die');
    Effects.shakeCanvas(canvas, 10, 400);
    if (lives <= 0) { endGame(); return; }
    ship.x = WIDTH / 2; ship.y = HEIGHT / 2; ship.vx = ship.vy = 0; ship.a = -Math.PI / 2;
    invuln = 100;
    updateInfo();
  }

  function endGame() {
    running = false; gameOver = true;
    sfx('over');
    high = Utils.highScore.save('asteroids-high', score, high);
    const lines = ['Score: ' + score + ' &nbsp;·&nbsp; Wave: ' + wave];
    if (dailyRun && typeof Daily !== 'undefined') lines.push(Daily.result('asteroids', score));
    Utils.showGameOver('asteroids-overlay', {
      lines,
      hint: 'Press R or Space, or click, to play again',
    });
    updateInfo();
  }

  const sfx = Utils.sfx;

  function updateInfo() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('asteroids-score', score);
    set('asteroids-high', high);
    set('asteroids-wave', wave);
    set('asteroids-lives', '▲'.repeat(Math.max(0, lives)) || '—');
    const note = document.getElementById('asteroids-note');
    if (note && ship) {
      const watching = rocks && wingmanTarget(ship, rocks, wingLevel);
      note.textContent = watching
        ? 'Pike has a pebble. The big rocks are still yours.'
        : 'Pike covers pebbles that get close. The big rocks are yours.';
    }
    paintNext();
  }

  function paintCta() {
    const restart = document.querySelector('#view-asteroids .game-controls button[data-key="R"]');
    const pauseBtn = document.getElementById('asteroids-pause-btn');
    const idle = !running || gameOver;
    if (restart) restart.classList.toggle('primary', idle);
    if (pauseBtn) pauseBtn.classList.toggle('primary', !!paused && !idle);
  }

  function paintNext() {
    paintCta();
    const next = document.getElementById('asteroids-next');
    if (!next) return;
    if (gameOver) next.textContent = 'Click or Space for a new run';
    else if (paused) next.textContent = 'Esc resumes';
    else if (running) next.textContent = 'Clear every rock';
    else next.textContent = 'Click the board to start';
  }

  function draw() {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // starfield-ish dots
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 40; i++) ctx.fillRect((i * 137) % WIDTH, (i * 89) % HEIGHT, 1, 1);

    // particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 20));
      ctx.fillStyle = p.color; ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    }
    ctx.globalAlpha = 1;

    // rocks
    ctx.lineWidth = 2;
    for (const r of rocks) {
      ctx.strokeStyle = 'hsl(' + r.hue + ',75%,62%)';
      ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 8;
      ctx.beginPath();
      for (let i = 0; i < r.shape.length; i++) {
        const ang = r.a + (i / r.shape.length) * Math.PI * 2;
        const rr = r.r * r.shape[i];
        const x = r.x + Math.cos(ang) * rr, y = r.y + Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.stroke();
    }
    ctx.shadowBlur = 0;

    // bullets
    ctx.fillStyle = '#fff'; ctx.shadowColor = '#fff'; ctx.shadowBlur = 8;
    for (const b of bullets) { ctx.beginPath(); ctx.arc(b.x, b.y, 2.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.shadowBlur = 0;
    if (ship) {
      const pose = wingmanPose(ship);
      ctx.save();
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.a);
      ctx.strokeStyle = '#7ee0ff';
      ctx.shadowColor = '#7ee0ff';
      ctx.shadowBlur = 8;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(8, 0); ctx.lineTo(-6, 5); ctx.lineTo(-3, 0); ctx.lineTo(-6, -5); ctx.closePath();
      ctx.stroke();
      ctx.restore();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#7ee0ff';
      ctx.font = '600 11px Inter, sans-serif';
      ctx.fillText('Pike', pose.x + 10, pose.y - 8);
    }
    ctx.fillStyle = '#7ee0ff';
    for (const b of wingShots) { ctx.beginPath(); ctx.arc(b.x, b.y, 2.2, 0, Math.PI * 2); ctx.fill(); }

    // UFO saucer + its shots
    if (ufo) {
      ctx.save();
      ctx.translate(ufo.x, ufo.y);
      ctx.strokeStyle = '#F778BA'; ctx.shadowColor = '#F778BA'; ctx.shadowBlur = 10; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 0, 16, 6, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -4, 7, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(16, 0); ctx.stroke();
      ctx.restore();
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = '#F778BA'; ctx.shadowColor = '#F778BA'; ctx.shadowBlur = 8;
    for (const s of ufoShots) { ctx.beginPath(); ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2); ctx.fill(); }
    ctx.shadowBlur = 0;

    // ship (blink while invulnerable)
    if (running && (invuln <= 0 || Math.floor(invuln / 6) % 2 === 0)) {
      ctx.save();
      ctx.translate(ship.x, ship.y); ctx.rotate(ship.a);
      ctx.strokeStyle = '#22d3ee'; ctx.shadowColor = '#22d3ee'; ctx.shadowBlur = 12; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(SHIP_R, 0);
      ctx.lineTo(-SHIP_R * 0.8, -SHIP_R * 0.7);
      ctx.lineTo(-SHIP_R * 0.4, 0);
      ctx.lineTo(-SHIP_R * 0.8, SHIP_R * 0.7);
      ctx.closePath(); ctx.stroke();
      ctx.restore();
      ctx.shadowBlur = 0;
    }

    // Hyperspace readiness — dim while recharging so H isn't a mystery.
    if (running) {
      ctx.font = '11px JetBrains Mono, monospace';
      ctx.fillStyle = hyperCd <= 0 ? '#A371F7' : 'rgba(163,113,247,0.30)';
      ctx.fillText(hyperCd <= 0 ? 'H · HYPERSPACE READY' : 'H · RECHARGING', 10, HEIGHT - 10);
    }

    // Extra-life callout
    if (lifeFlashUntil > performance.now()) {
      ctx.fillStyle = '#3FB950'; ctx.shadowColor = '#3FB950'; ctx.shadowBlur = 10;
      ctx.font = 'bold 18px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('EXTRA LIFE!', WIDTH / 2, 56);
      ctx.shadowBlur = 0; ctx.textAlign = 'left';
    }

    if (!running && !gameOver) {
      ctx.fillStyle = 'rgba(13,17,23,0.72)';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = '#E6EDF3'; ctx.textAlign = 'center';
      ctx.font = 'bold 22px JetBrains Mono, monospace';
      ctx.fillText('VECTOR STORM', WIDTH / 2, HEIGHT / 2 - 14);
      ctx.font = '13px Inter, sans-serif'; ctx.fillStyle = '#7D8590';
      ctx.fillText('Rotate ← → · thrust ↑ · fire Space · hyperspace H  (buttons on touch)', WIDTH / 2, HEIGHT / 2 + 12);
      ctx.fillText('Click, Space, or tap to start', WIDTH / 2, HEIGHT / 2 + 34);
      ctx.textAlign = 'left';
    }

    if (running && paused) {
      ctx.fillStyle = 'rgba(13,17,23,0.72)';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = '#E6EDF3'; ctx.textAlign = 'center';
      ctx.font = 'bold 22px JetBrains Mono, monospace';
      ctx.fillText('PAUSED', WIDTH / 2, HEIGHT / 2 - 6);
      ctx.font = '13px Inter, sans-serif'; ctx.fillStyle = '#7D8590';
      ctx.fillText('Press P/Esc, tap, or hit Resume to continue', WIDTH / 2, HEIGHT / 2 + 18);
      ctx.textAlign = 'left';
    }
  }

  function destroy() {
    loop.stop();
    clearKeys();
    dailyRun = false;
    if (typeof Daily !== 'undefined') Daily.disarm('asteroids');
    // Shell re-inits a view only once and won't redraw on return — paint the
    // idle start screen now so returning doesn't show a frozen frame.
    running = false; gameOver = false; paused = false;
    updatePauseBtn();
    const ov = document.getElementById('asteroids-overlay'); if (ov) ov.style.display = 'none';
    draw();
  }

  return {
    init, start, destroy, togglePause, setWing,
    rules: {
      wrapPoint, capVelocity, takePress, pressPairMs: PRESS_PAIR_MS,
      width: WIDTH, height: HEIGHT, maxSpeed: MAX_SPEED,
      wingmanPose, wingmanTarget, wing: WING,
    },
  };
})();
