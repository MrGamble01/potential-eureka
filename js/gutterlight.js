/* Gutterlight — nine holes of table golf.
   Drag from the ball, or aim with the arrows and putt with Space.
   The best completed round stays in this browser. */

const GutterlightGame = (() => {
  const W = 640;
  const H = 360;
  const HOLES = [
    { tee: [78, 180], cup: [560, 180], walls: [], water: [] },
    { tee: [70, 70], cup: [560, 290], walls: [[250, 40, 28, 200]], water: [] },
    { tee: [80, 280], cup: [540, 80], walls: [[180, 0, 220, 28], [300, 160, 28, 200]], water: [] },
    { tee: [80, 180], cup: [500, 180], walls: [], water: [[250, 120, 140, 120]] },
    { tee: [70, 180], cup: [570, 180], walls: [[160, 40, 28, 110], [160, 210, 28, 110], [360, 40, 28, 110], [360, 210, 28, 110]], water: [] },
    { tee: [90, 90], cup: [520, 270], walls: [[200, 80, 240, 22]], water: [], sand: [[140, 200, 160, 70]] },
    { tee: [80, 180], cup: [470, 180], walls: [], water: [[250, 40, 130, 110]], sand: [] },
    { tee: [70, 60], cup: [500, 300], walls: [[120, 140, 400, 22], [120, 220, 22, 140]], water: [] },
    { tee: [90, 180], cup: [520, 180], walls: [[230, 70, 26, 90], [380, 200, 26, 90]], water: [[300, 150, 50, 60]], sand: [[160, 250, 90, 40]] },
  ];

  let canvas, ctx, loop;
  let hole, ball, angle, power, strokes, total, best, moving, paused, over, pulse;
  let drag = null;
  let dailyRun = false;
  let caddyLevel = 'fair';
  let vesperSum = 0;
  let duel = '';

  const CADDY = {
    quiet: { id: 'quiet', spread: 0.42, powerSlop: 0.22 },
    fair: { id: 'fair', spread: 0.14, powerSlop: 0.08 },
    sharp: { id: 'sharp', spread: 0.04, powerSlop: 0.03 },
  };
  // Vesper plays a card, not your ball. Quiet is loose, sharp is hot.
  const PAR = [2, 3, 4, 3, 4, 3, 3, 4, 4];

  function normAngle(d) {
    let n = d;
    while (n > Math.PI) n -= Math.PI * 2;
    while (n < -Math.PI) n += Math.PI * 2;
    return n;
  }

  function pointInRect(x, y, rect) {
    return x >= rect[0] && x <= rect[0] + rect[2] && y >= rect[1] && y <= rect[1] + rect[3];
  }

  function hazardsOf(layout) {
    return (layout.walls || []).concat(layout.water || []);
  }

  function segmentHits(x0, y0, x1, y1, rects) {
    const steps = 28;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      for (let r = 0; r < rects.length; r++) {
        if (pointInRect(x, y, rects[r])) return true;
      }
    }
    return false;
  }

  // A clear lane bends around the first wall or pond. Nix never putts.
  function laneAim(layout, ball) {
    const cup = layout.cup;
    const direct = Math.atan2(cup[1] - ball.y, cup[0] - ball.x);
    const hazards = hazardsOf(layout);
    if (!segmentHits(ball.x, ball.y, cup[0], cup[1], hazards)) {
      return { angle: direct, blocked: false };
    }
    const dx = cup[0] - ball.x;
    const dy = cup[1] - ball.y;
    const len = Math.hypot(dx, dy) || 1;
    const px = -dy / len;
    const py = dx / len;
    let best = null;
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? 1 : -1;
      for (let mag = 36; mag <= 240; mag += 18) {
        for (let a = 0; a < 3; a++) {
          const along = 0.35 + a * 0.2;
          const wx = ball.x + dx * along + px * side * mag;
          const wy = ball.y + dy * along + py * side * mag;
          if (wx < 28 || wy < 28 || wx > W - 28 || wy > H - 28) continue;
          if (hazards.some((rect) => pointInRect(wx, wy, rect))) continue;
          if (segmentHits(ball.x, ball.y, wx, wy, hazards)) continue;
          if (segmentHits(wx, wy, cup[0], cup[1], hazards)) continue;
          const angle = Math.atan2(wy - ball.y, wx - ball.x);
          const bend = Math.abs(normAngle(angle - direct));
          if (!best || bend < best.bend) best = { angle, bend };
        }
      }
    }
    if (best) return { angle: best.angle, blocked: true };
    return { angle: direct, blocked: true };
  }

  function caddyRead(layout, ball, levelId, holeIndex) {
    const level = CADDY[levelId] || CADDY.fair;
    const lane = laneAim(layout, ball);
    const sign = ((Math.round(ball.x) + holeIndex) % 2 === 0) ? 1 : -1;
    const angle = lane.angle + sign * level.spread;
    const dist = Math.hypot(layout.cup[0] - ball.x, layout.cup[1] - ball.y);
    let power = Math.max(0.22, Math.min(0.9, dist / 480));
    power = Math.max(0.15, Math.min(1, power + ((holeIndex % 3) - 1) * level.powerSlop));
    const water = layout.water || [];
    const wet = water.length && segmentHits(ball.x, ball.y, layout.cup[0], layout.cup[1], water);
    let call = 'Nix: the cup is open. A steady putt.';
    if (wet) call = 'Nix: water sits on the straight line. Bend around it.';
    else if (lane.blocked) call = 'Nix: the straight line is taken. Bend past it.';
    if (level.id === 'quiet') {
      call = lane.blocked || wet ? 'Nix: not straight. Somewhere off that line.' : 'Nix: toward the cup, more or less.';
    }
    return { angle, power, call, blocked: lane.blocked };
  }

  function caddyNote(layout, ball, aim, read) {
    if (Math.abs(normAngle(aim - read.angle)) < 0.12) return 'Nix: that is the line.';
    const reach = 280;
    const x1 = ball.x + Math.cos(aim) * reach;
    const y1 = ball.y + Math.sin(aim) * reach;
    if ((layout.water || []).length && segmentHits(ball.x, ball.y, x1, y1, layout.water)) {
      return 'Nix: that aim finds the water.';
    }
    return read.call;
  }

  function vesperHole(levelId, holeIndex) {
    const par = PAR[holeIndex] == null ? 4 : PAR[holeIndex];
    if (levelId === 'quiet') return par + 2;
    if (levelId === 'sharp') return Math.max(2, par - 1);
    return par;
  }

  function loadCaddy() {
    try {
      const saved = localStorage.getItem('gutter-caddy');
      if (saved === 'quiet' || saved === 'fair' || saved === 'sharp') return saved;
    } catch (e) { /* private mode */ }
    return 'fair';
  }

  function setCaddy(levelId) {
    if (!CADDY[levelId]) return;
    caddyLevel = levelId;
    try { localStorage.setItem('gutter-caddy', levelId); } catch (e) { /* private mode */ }
    const sel = document.getElementById('gutter-caddy');
    if (sel && sel.value !== levelId) sel.value = levelId;
    updateInfo();
    draw();
  }

  function init() {
    canvas = document.getElementById('gutter-canvas');
    if (!canvas) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = '100%';
    canvas.style.maxWidth = W + 'px';
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    best = Utils.highScore.load('gutter-best');
    caddyLevel = loadCaddy();
    const sel = document.getElementById('gutter-caddy');
    if (sel) {
      sel.value = caddyLevel;
      if (!sel.dataset.bound) {
        sel.dataset.bound = '1';
        sel.addEventListener('change', () => setCaddy(sel.value));
      }
    }
    resetRound(false);
    updateInfo();
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    document.addEventListener('keydown', Utils.whenViewActive('view-gutterlight', onKey));
    loop = Utils.gameLoop(tick);
    loop.start();
    draw();
  }

  function course() { return HOLES[hole]; }

  function resetRound(run) {
    hole = 0;
    total = 0;
    vesperSum = 0;
    duel = '';
    paused = false;
    over = false;
    pulse = 0;
    dailyRun = (typeof Daily !== 'undefined') && Daily.begin('gutterlight');
    layBall();
    syncPause();
    const ov = document.getElementById('gutter-overlay');
    if (ov) ov.style.display = 'none';
    if (run) Utils.sfx('start');
  }

  function layBall() {
    const tee = course().tee;
    ball = { x: tee[0], y: tee[1], vx: 0, vy: 0 };
    angle = Math.atan2(course().cup[1] - tee[1], course().cup[0] - tee[0]);
    power = 0.55;
    strokes = 0;
    moving = false;
  }

  function start() {
    resetRound(true);
    updateInfo();
    if (loop) loop.start();
    draw();
  }

  function resume() {
    if (loop) loop.start();
    draw();
  }

  function restart() {
    if (over) { start(); return; }
    total = Math.max(0, total - strokes);
    duel = '';
    layBall();
    paused = false;
    syncPause();
    updateInfo();
    Utils.sfx('start');
    draw();
  }

  function togglePause() {
    if (over) return;
    paused = !paused;
    syncPause();
    draw();
  }

  function syncPause() {
    const btn = document.getElementById('gutter-pause');
    if (btn) btn.textContent = paused ? 'Resume' : 'Pause';
  }

  function onKey(e) {
    if (e.key === 'p' || e.key === 'P') { e.preventDefault(); togglePause(); return; }
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); restart(); return; }
    if (paused || over || moving) return;
    if (e.key === 'ArrowLeft') { angle -= 0.08; e.preventDefault(); }
    else if (e.key === 'ArrowRight') { angle += 0.08; e.preventDefault(); }
    else if (e.key === 'ArrowUp') { power = Math.min(1, power + 0.06); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { power = Math.max(0.15, power - 0.06); e.preventDefault(); }
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); putt(angle, power); }
    updateInfo();
    draw();
  }

  // A rotation can report the canvas at 0×0 for a frame. Dividing by that
  // width made the aim NaN, and the putt that followed never reached the cup.
  function boardPoint(rect, clientX, clientY) {
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
    const x = (clientX - rect.left) / rect.width * W;
    const y = (clientY - rect.top) / rect.height * H;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y };
  }

  function localPoint(e) {
    return boardPoint(canvas.getBoundingClientRect(), e.clientX, e.clientY);
  }

  function onDown(e) {
    if (paused || over || moving) return;
    const p = localPoint(e);
    if (!p) return;
    drag = p;
    canvas.setPointerCapture?.(e.pointerId);
  }

  function onMove(e) {
    if (!drag || paused || moving) return;
    const p = localPoint(e);
    if (!p) return;
    const dx = p.x - ball.x;
    const dy = p.y - ball.y;
    const len = Math.hypot(dx, dy);
    if (len < 8) return;
    angle = Math.atan2(dy, dx);
    power = Math.max(0.15, Math.min(1, len / 160));
    updateInfo();
    draw();
  }

  function onUp() {
    if (!drag || paused || over || moving) { drag = null; return; }
    drag = null;
    putt(angle, power);
  }

  function puttVelocity(aim, force) {
    const speed = 2.4 + force * 7.2;
    return { vx: Math.cos(aim) * speed, vy: Math.sin(aim) * speed };
  }

  // A ball within 7px of a wall bounces on the wider axis and is
  // pushed 8px clear, keeping 72% of its speed.
  function bounceBall(x, y, vx, vy, rect) {
    const rx = rect[0], ry = rect[1], w = rect[2], h = rect[3];
    const nx = Math.max(rx, Math.min(x, rx + w));
    const ny = Math.max(ry, Math.min(y, ry + h));
    const dx = x - nx;
    const dy = y - ny;
    if (dx * dx + dy * dy > 49) return null;
    if (Math.abs(dx) > Math.abs(dy)) {
      return { x: dx >= 0 ? rx + w + 8 : rx - 8, y: y, vx: vx * -0.72, vy: vy };
    }
    return { x: x, y: dy >= 0 ? ry + h + 8 : ry - 8, vx: vx, vy: vy * -0.72 };
  }

  function putt(aim, force) {
    const vel = puttVelocity(aim, force);
    ball.vx = vel.vx;
    ball.vy = vel.vy;
    moving = true;
    duel = '';
    strokes += 1;
    total += 1;
    Utils.sfx('lock');
    updateInfo();
  }

  function hitRect(rect) {
    const next = bounceBall(ball.x, ball.y, ball.vx, ball.vy, rect);
    if (!next) return false;
    ball.x = next.x;
    ball.y = next.y;
    ball.vx = next.vx;
    ball.vy = next.vy;
    Utils.sfx('bounce');
    return true;
  }

  function inRect(rect) {
    const [x, y, w, h] = rect;
    return ball.x > x && ball.x < x + w && ball.y > y && ball.y < y + h;
  }

  function tick() {
    pulse += 0.08;
    if (!paused && moving && !over) {
      const layout = course();
      ball.x += ball.vx;
      ball.y += ball.vy;
      ball.vx *= 0.985;
      ball.vy *= 0.985;
      for (const sand of layout.sand || []) {
        if (inRect(sand)) { ball.vx *= 0.9; ball.vy *= 0.9; }
      }
      for (const wall of layout.walls) hitRect(wall);
      const wet = (layout.water || []).some(inRect);
      const off = ball.x < 12 || ball.y < 12 || ball.x > W - 12 || ball.y > H - 12;
      if (wet || off) {
        Utils.sfx('die');
        strokes += 1;
        total += 1;
        updateInfo();
        const tee = layout.tee;
        ball.x = tee[0];
        ball.y = tee[1];
        ball.vx = 0;
        ball.vy = 0;
        moving = false;
      }
      const cup = layout.cup;
      const dist = Math.hypot(ball.x - cup[0], ball.y - cup[1]);
      const speed = Math.hypot(ball.vx, ball.vy);
      if (dist < 16 && speed < 2.4) sink();
      else if (speed < 0.08) {
        ball.vx = 0;
        ball.vy = 0;
        moving = false;
        if (strokes >= 8) sink(true);
      }
    }
    draw();
  }

  function sink(mercy) {
    const theirs = vesperHole(caddyLevel, hole);
    const mine = strokes;
    vesperSum += theirs;
    duel = mine < theirs
      ? 'You took the hole, ' + mine + ' to Vesper\'s ' + theirs + '.'
      : mine > theirs
        ? 'Vesper took the hole, ' + theirs + ' to your ' + mine + '.'
        : 'The hole was halved at ' + mine + '.';
    moving = false;
    ball.vx = 0;
    ball.vy = 0;
    ball.x = course().cup[0];
    ball.y = course().cup[1];
    Utils.sfx(mercy ? 'over' : 'clear');
    if (hole >= HOLES.length - 1) finish();
    else {
      hole += 1;
      layBall();
      updateInfo();
    }
  }

  function finish() {
    over = true;
    if (!best || total < best) best = total;
    try { localStorage.setItem('gutter-best', String(best)); } catch {}
    Utils.sfx('reveal');
    const lines = [
      'Round in ' + total + ' strokes',
      'Vesper\'s card: ' + vesperSum,
      best ? 'Best round: ' + best : '',
    ];
    if (dailyRun && typeof Daily !== 'undefined') lines.push(Daily.result('gutterlight', total, 'min'));
    Utils.showGameOver('gutter-overlay', {
      lines,
      hint: 'New round deals the nine again',
    });
    updateInfo();
  }

  function updateInfo() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('gutter-hole', over ? String(HOLES.length) : String(hole + 1));
    set('gutter-strokes', String(strokes));
    set('gutter-total', String(total));
    set('gutter-best', best ? String(best) : '—');
    set('gutter-vesper', String(vesperSum));
    const note = document.getElementById('gutter-note');
    if (note) {
      if (over) note.textContent = 'Vesper carded ' + vesperSum + '. Nix is packing the bag.';
      else if (duel) note.textContent = duel;
      else if (moving) note.textContent = 'Nix is watching the ball.';
      else note.textContent = caddyNote(course(), ball, angle, caddyRead(course(), ball, caddyLevel, hole));
    }
  }

  function draw() {
    if (!ctx) return;
    const layout = course();
    ctx.fillStyle = '#102018';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#1c3d2c';
    roundRect(18, 18, W - 36, H - 36, 18);
    ctx.fill();
    for (const sand of layout.sand || []) {
      ctx.fillStyle = '#c4a15a';
      ctx.fillRect(sand[0], sand[1], sand[2], sand[3]);
    }
    for (const water of layout.water || []) {
      ctx.fillStyle = '#1a4c68';
      ctx.fillRect(water[0], water[1], water[2], water[3]);
    }
    for (const wall of layout.walls) {
      ctx.fillStyle = '#d7dde6';
      ctx.fillRect(wall[0], wall[1], wall[2], wall[3]);
    }
    ctx.fillStyle = '#07080d';
    ctx.beginPath();
    ctx.arc(layout.cup[0], layout.cup[1], 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e3b341';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (!moving && !over) {
      const read = caddyRead(layout, ball, caddyLevel, hole);
      ctx.save();
      ctx.translate(ball.x, ball.y);
      ctx.rotate(read.angle);
      ctx.strokeStyle = 'rgba(126,224,255,0.9)';
      ctx.lineWidth = 2;
      ctx.setLineDash([2, 7]);
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(34 + read.power * 78, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      const ox = Math.cos(read.angle + Math.PI / 2) * 18;
      const oy = Math.sin(read.angle + Math.PI / 2) * 18;
      ctx.save();
      ctx.translate(ball.x + ox, ball.y + oy);
      ctx.fillStyle = '#7ee0ff';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 6);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#7ee0ff';
      ctx.font = '600 11px Outfit, Inter, sans-serif';
      ctx.fillText('Nix', 8, 4);
      ctx.restore();
      ctx.save();
      ctx.translate(ball.x, ball.y);
      ctx.rotate(angle);
      ctx.strokeStyle = 'rgba(227,179,65,' + (0.45 + Math.sin(pulse) * 0.25) + ')';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(28 + power * 120, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
    ctx.fillStyle = '#f4efe4';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e6edf3';
    ctx.font = '600 13px Outfit, Inter, sans-serif';
    ctx.fillText('Hole ' + (hole + 1) + ' / ' + HOLES.length, 28, 40);
    if (paused) {
      ctx.fillStyle = 'rgba(7,8,13,0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#e6edf3';
      ctx.font = '600 28px Outfit, Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused', W / 2, H / 2);
      ctx.textAlign = 'left';
    }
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
    if (loop) loop.stop();
    paused = false;
    over = false;
    const ov = document.getElementById('gutter-overlay');
    if (ov) ov.style.display = 'none';
    resetRound(false);
    updateInfo();
    draw();
  }

  return {
    init, start, resume, destroy, togglePause, restart, setCaddy,
    rules: { puttVelocity, bounceBall, boardPoint, caddyRead, caddyNote, laneAim, vesperHole, par: PAR },
  };
})();
