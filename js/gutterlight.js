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
  let trail = [];
  let callout = null;
  let lipped = false;
  let dailyRun = false;

  function init() {
    canvas = document.getElementById('gutter-canvas');
    if (!canvas) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = '100%';
    canvas.style.maxWidth = '100%';
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    best = Utils.highScore.load('gutter-best');
    resetRound(false);
    updateInfo();
    canvas.tabIndex = -1;
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    const ov = document.getElementById('gutter-overlay');
    if (ov && !ov.dataset.restartBound) {
      ov.dataset.restartBound = '1';
      ov.addEventListener('click', () => { if (over) start(); });
    }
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
    paused = false;
    over = false;
    pulse = 0;
    dailyRun = (typeof Daily !== 'undefined') && Daily.begin('gutterlight');
    drag = null;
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
    trail = [];
    callout = null;
    lipped = false;
  }

  function say(text) {
    callout = { text, frames: 110 };
  }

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

  function isPlayKey(key) {
    const lower = key.length === 1 ? key.toLowerCase() : key;
    return key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown'
      || key === ' ' || key === 'Enter'
      || lower === 'a' || lower === 'd' || lower === 'w' || lower === 's';
  }

  function start() {
    resetRound(true);
    updateInfo();
    if (loop) loop.start();
    draw();
    holdBoardFocus();
  }

  function resume() {
    if (loop) loop.start();
    draw();
  }

  function restart() {
    if (over) { start(); return; }
    total = Math.max(0, total - strokes);
    layBall();
    paused = false;
    drag = null;
    syncPause();
    updateInfo();
    Utils.sfx('start');
    draw();
    holdBoardFocus();
  }

  function togglePause() {
    if (over) return;
    paused = !paused;
    drag = null;
    syncPause();
    draw();
    holdBoardFocus();
  }

  function syncPause() {
    const btn = document.getElementById('gutter-pause');
    if (!btn) return;
    btn.disabled = !!over;
    btn.textContent = paused ? 'Resume' : 'Pause';
  }

  function onKey(e) {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      e.preventDefault();
      if (!e.repeat) togglePause();
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      if (!e.repeat) restart();
      return;
    }
    if ((e.key === ' ' || e.key === 'Enter') && over) {
      e.preventDefault();
      if (!e.repeat) start();
      return;
    }
    if (paused || over || moving) {
      if (isPlayKey(e.key)) e.preventDefault();
      return;
    }
    const key = e.key.toLowerCase();
    if (e.key === 'ArrowLeft' || key === 'a') { angle -= 0.08; e.preventDefault(); }
    else if (e.key === 'ArrowRight' || key === 'd') { angle += 0.08; e.preventDefault(); }
    else if (e.key === 'ArrowUp' || key === 'w') { power = Math.min(1, power + 0.06); e.preventDefault(); }
    else if (e.key === 'ArrowDown' || key === 's') { power = Math.max(0.15, power - 0.06); e.preventDefault(); }
    else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) putt(angle, power);
    }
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

  function reduceMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function tick() {
    if (!reduceMotion()) pulse += 0.08;
    if (callout) {
      callout.frames -= 1;
      if (callout.frames <= 0) callout = null;
    }
    if (!paused && moving && !over) {
      const layout = course();
      trail.push({ x: ball.x, y: ball.y });
      if (trail.length > 14) trail.shift();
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
        trail = [];
        say(wet ? 'Water. Back to the tee.' : 'Out of bounds. Back to the tee.');
      }
      const cup = layout.cup;
      const dist = Math.hypot(ball.x - cup[0], ball.y - cup[1]);
      const speed = Math.hypot(ball.vx, ball.vy);
      if (dist > 48) lipped = false;
      if (dist < 16 && speed < 2.4) sink();
      else if (dist < 18 && speed >= 2.4 && !lipped) { say('Too fast for the cup.'); lipped = true; }
      else if (speed < 0.08) {
        ball.vx = 0;
        ball.vy = 0;
        moving = false;
        trail = [];
        if (strokes >= 8) sink(true);
      }
    }
    draw();
  }

  function sink(mercy) {
    moving = false;
    ball.vx = 0;
    ball.vy = 0;
    ball.x = course().cup[0];
    ball.y = course().cup[1];
    Utils.sfx(mercy ? 'over' : 'clear');
    if (hole >= HOLES.length - 1) finish();
    else {
      const sunk = strokes;
      hole += 1;
      layBall();
      say(mercy
        ? (coarsePointer() ? 'Hole maxed. Next hole — drag to putt.' : 'Hole maxed. Next hole — drag or Space.')
        : (coarsePointer() ? 'Sunk in ' + sunk + '. Next hole — drag to putt.' : 'Sunk in ' + sunk + '. Next hole — drag or Space.'));
      updateInfo();
    }
  }

  function finish() {
    over = true;
    if (!best || total < best) best = total;
    try { localStorage.setItem('gutter-best', String(best)); } catch {}
    Utils.sfx('reveal');
    const lines = ['Round in ' + total + ' strokes', best ? 'Best round: ' + best : ''];
    if (dailyRun && typeof Daily !== 'undefined') lines.push(Daily.result('gutterlight', total, 'min'));
    const ov = document.getElementById('gutter-overlay');
    if (ov) {
      ov.style.display = 'flex';
      const linesHtml = lines.filter(Boolean).map(l => '<p>' + l + '</p>').join('');
      ov.innerHTML = '<h2>ROUND</h2>' + linesHtml + '<p style="font-size:15px;color:#d5deea">' + (coarsePointer() ? 'Tap the card, or New Round' : 'Press R, Space, or New Round') + '</p>';
    }
    syncPause();
    updateInfo();
  }

  function updateInfo() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('gutter-hole', over ? String(HOLES.length) : String(hole + 1));
    set('gutter-strokes', String(strokes));
    set('gutter-power', Math.round(power * 100) + '%');
    set('gutter-total', String(total));
    set('gutter-best', best ? String(best) : '—');
    const bestStat = document.getElementById('gutter-best-stat');
    if (bestStat) bestStat.hidden = !best;
  }

  function coarsePointer() {
    return window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  }

  function laptopHud() {
    return window.matchMedia && window.matchMedia('(min-width: 1100px) and (min-height: 700px)').matches;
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
    ctx.lineWidth = 3;
    ctx.stroke();
    if (!moving && !over) {
      const reach = 36 + power * 132;
      ctx.save();
      ctx.translate(ball.x, ball.y);
      ctx.rotate(angle);
      ctx.strokeStyle = 'rgba(242,193,78,' + (0.82 + Math.sin(pulse) * 0.16) + ')';
      ctx.fillStyle = ctx.strokeStyle;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(reach, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(reach + 12, 0);
      ctx.lineTo(reach - 2, -7);
      ctx.lineTo(reach - 2, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(7,8,13,0.55)';
      roundRect(24, H - 34, 148, 16, 8);
      ctx.fill();
      ctx.fillStyle = '#f2c14e';
      roundRect(26, H - 32, 144 * power, 12, 6);
      ctx.fill();
      if (!paused && strokes === 0 && !laptopHud()) {
        ctx.fillStyle = '#f4efe4';
        ctx.font = '600 14px Outfit, Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(coarsePointer() ? 'Drag from the ball to putt' : 'Drag from the ball, or press Space', W / 2, H - 48);
        ctx.textAlign = 'left';
      }
    }
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      ctx.globalAlpha = ((i + 1) / trail.length) * 0.4;
      ctx.fillStyle = '#f4efe4';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 2 + (i / trail.length) * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f4efe4';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4efe4';
    ctx.font = '700 20px Outfit, Inter, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 4;
    ctx.fillText('Hole ' + (hole + 1) + ' / ' + HOLES.length, 24, 36);
    ctx.shadowBlur = 0;
    if (callout) {
      ctx.font = '700 16px Outfit, Inter, sans-serif';
      const tw = ctx.measureText(callout.text).width;
      const pw = Math.min(W - 48, tw + 28);
      const px = (W - pw) / 2;
      ctx.fillStyle = 'rgba(7,8,13,0.78)';
      roundRect(px, 48, pw, 28, 8);
      ctx.fill();
      ctx.fillStyle = '#f4efe4';
      ctx.textAlign = 'center';
      ctx.fillText(callout.text, W / 2, 68);
      ctx.textAlign = 'left';
    }
    if (paused) {
      ctx.fillStyle = 'rgba(7,8,13,0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#e6edf3';
      ctx.font = '600 28px Outfit, Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused', W / 2, H / 2 - 8);
      ctx.font = '600 16px Outfit, Inter, sans-serif';
      ctx.fillStyle = '#d5deea';
      ctx.fillText(coarsePointer() ? 'Tap Resume' : 'Esc or P to resume', W / 2, H / 2 + 22);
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
    drag = null;
    moving = false;
    const ov = document.getElementById('gutter-overlay');
    if (ov) ov.style.display = 'none';
    resetRound(false);
    updateInfo();
    draw();
  }

  return { init, start, resume, destroy, togglePause, restart, rules: { puttVelocity, bounceBall, boardPoint } };
})();
