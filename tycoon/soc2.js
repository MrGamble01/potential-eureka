/* SOC 2 badges for Startup Tycoon.
   Pure rules live at the top. The panel mounts only when the office
   calls attach(), and Beagle Sim never does. Old saves omit `soc2`
   and hydrate to "no badges, no audit". */
(function (root) {
  var TYPE1 = { id: 'type1', cost: 2500, seconds: 60, minTeam: 3, mult: 1.4, label: 'SOC 2 Type I', short: 'I' };
  var TYPE2 = { id: 'type2', cost: 12000, seconds: 180, minTeam: 5, minMorale: 55, mult: 1.55, label: 'SOC 2 Type II', short: 'II', needs: 'type1' };
  var SPEC = { type1: TYPE1, type2: TYPE2 };
  var QUIPS = {
    type1: [
      'screenshot of MFA enabled',
      'the password is on a sticky note, but the drawer locks',
      'POLICY.md says we have a policy',
      'rotated the secret. it was "secret".',
      'evidence: a slack message that says "sure"',
    ],
    type2: [
      'observation window: nobody deploy from a coffee shop',
      'the auditor is counting hoodies. keep headcount up',
      'evidence request: a screenshot of the screenshot of MFA',
      'please do not unionize the deploy button',
      'control passed: we said we would not, and we mostly did not',
    ],
  };

  var live = fresh();
  var engaged = false;
  var bridge = null;
  var paintAcc = 0;
  var built = false;

  function fresh() {
    return { v: 1, earned: { type1: false, type2: false }, active: null };
  }

  function clone(state) {
    return {
      v: 1,
      earned: { type1: !!(state && state.earned && state.earned.type1), type2: !!(state && state.earned && state.earned.type2) },
      active: state && state.active ? {
        id: state.active.id,
        elapsed: Number(state.active.elapsed) || 0,
        quip: state.active.quip || '',
      } : null,
    };
  }

  function money(n) {
    var v = Math.max(0, Math.round(Number(n) || 0));
    return '$' + String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function timeLabel(seconds) {
    if (seconds >= 120 && seconds % 60 === 0) return (seconds / 60) + ' min';
    return seconds + 's';
  }

  function multLabel(m) {
    return '×' + (Math.round(m * 100) / 100).toFixed(2);
  }

  function readCtx(ctx) {
    var c = ctx || {};
    return {
      team: Number.isFinite(c.team) ? c.team : 0,
      cash: Number.isFinite(c.cash) ? c.cash : 0,
      morale: Number.isFinite(c.morale) ? c.morale : null,
    };
  }

  function earnedOf(state) {
    if (!state) return live.earned;
    if (state.earned) return state.earned;
    return state;
  }

  function revenueMult(state) {
    var earned = earnedOf(state);
    var milli = 1000;
    if (earned && earned.type1) milli = Math.round(milli * TYPE1.mult);
    if (earned && earned.type2) milli = Math.round(milli * TYPE2.mult);
    return milli / 1000;
  }

  function holdReason(id, ctx) {
    var spec = SPEC[id];
    var c = readCtx(ctx);
    if (!spec) return null;
    if (c.team < spec.minTeam) {
      return 'Need ' + spec.minTeam + ' people on the team (you have ' + Math.max(0, Math.floor(c.team)) + ')';
    }
    if (spec.minMorale && c.morale !== null && c.morale < spec.minMorale) {
      return 'Morale ' + Math.round(c.morale) + ' — hold ' + spec.minMorale + ' through the observation window';
    }
    return null;
  }

  function canStart(state, id, ctx) {
    var spec = SPEC[id];
    var s = state || live;
    var c = readCtx(ctx);
    var reasons = [];
    if (!spec) return { ok: false, reasons: ['Unknown audit'] };
    if (s.earned && s.earned[id]) return { ok: false, reasons: ['Already on the books'] };
    if (s.active) return { ok: false, reasons: ['An audit is already in the stairwell'] };
    if (spec.needs && !(s.earned && s.earned[spec.needs])) reasons.push('Earn Type I first');
    if (c.cash < spec.cost) reasons.push('Need ' + money(spec.cost - c.cash) + ' more');
    if (c.team < spec.minTeam) reasons.push('Need ' + spec.minTeam + ' people on the team');
    if (spec.minMorale && c.morale !== null && c.morale < spec.minMorale) {
      reasons.push('Morale ' + Math.round(c.morale) + ' — need ' + spec.minMorale);
    }
    return { ok: reasons.length === 0, reasons: reasons };
  }

  function quipFor(id, index) {
    var list = QUIPS[id] || QUIPS.type1;
    var i = Math.abs(index | 0) % list.length;
    return list[i];
  }

  function start(state, id, ctx) {
    var gate = canStart(state, id, ctx);
    if (!gate.ok) return { ok: false, reasons: gate.reasons, state: clone(state), cost: 0 };
    var spec = SPEC[id];
    var next = clone(state);
    var pick = ctx && Number.isFinite(ctx.quipIndex) ? ctx.quipIndex : 0;
    next.active = { id: id, elapsed: 0, quip: quipFor(id, pick) };
    return { ok: true, reasons: [], state: next, cost: spec.cost };
  }

  function tick(state, dt, ctx) {
    var s = clone(state || live);
    if (!s.active || !SPEC[s.active.id]) return { state: s, earned: null, paused: null, quip: '' };
    var spec = SPEC[s.active.id];
    var why = holdReason(s.active.id, ctx);
    if (why) return { state: s, earned: null, paused: why, quip: s.active.quip };
    var step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 1) : 0;
    s.active.elapsed = Math.min(spec.seconds, s.active.elapsed + step);
    if (s.active.elapsed >= spec.seconds - 1e-9) {
      var id = s.active.id;
      var quip = s.active.quip;
      s.earned[id] = true;
      if (id === 'type2') s.earned.type1 = true;
      s.active = null;
      return { state: s, earned: id, paused: null, quip: quip };
    }
    return { state: s, earned: null, paused: null, quip: s.active.quip };
  }

  function footerQuip(state) {
    if (state.active && state.active.quip) return state.active.quip;
    if (state.earned && state.earned.type2) return 'The logo finally returned the email.';
    if (state.earned && state.earned.type1) return QUIPS.type2[0];
    return QUIPS.type1[0];
  }

  function rowView(state, id, ctx) {
    var spec = SPEC[id];
    var c = readCtx(ctx);
    var earned = !!(state.earned && state.earned[id]);
    var active = state.active && state.active.id === id;
    var progress = 0;
    var status = 'locked';
    var button = null;
    var line = '';
    var gate = canStart(state, id, c);
    if (earned) {
      status = 'earned';
      line = 'On the books. Enterprise deals ' + multLabel(spec.mult) + '.';
    } else if (active) {
      var why = holdReason(id, c);
      progress = Math.max(0, Math.min(1, state.active.elapsed / spec.seconds));
      status = why ? 'paused' : 'running';
      var left = Math.max(0, spec.seconds - state.active.elapsed);
      line = why ? ('Paused — ' + why) : (Math.ceil(left) + 's left · observation holding');
    } else if (gate.ok) {
      status = 'ready';
      button = 'Start ' + (id === 'type1' ? 'Type I' : 'Type II') + ' · ' + money(spec.cost);
      line = id === 'type2'
        ? 'Keep headcount and morale up while the auditor watches.'
        : 'The auditor can start today.';
    } else {
      status = 'locked';
      button = gate.reasons[0] || 'Locked';
      line = gate.reasons.slice(1).join(' · ');
    }
    var meta = money(spec.cost) + ' · ' + timeLabel(spec.seconds) + ' · ' + spec.minTeam + ' people';
    if (spec.minMorale) meta += ' · morale ' + spec.minMorale;
    return {
      id: id,
      status: status,
      progress: progress,
      button: button,
      line: line,
      meta: meta,
      title: spec.label + (earned ? ' earned. Deals ' + multLabel(revenueMult(state)) + '.' : ' locked. ' + meta + '.'),
    };
  }

  function view(state, ctx) {
    var s = state || live;
    return {
      multiplier: revenueMult(s),
      quip: footerQuip(s),
      type1: rowView(s, 'type1', ctx),
      type2: rowView(s, 'type2', ctx),
    };
  }

  function hydrate(raw) {
    var s = fresh();
    if (raw && typeof raw === 'object') {
      var earned = raw.earned && typeof raw.earned === 'object' ? raw.earned : raw;
      s.earned.type1 = !!(earned.type1 || earned.typeI);
      s.earned.type2 = !!(earned.type2 || earned.typeII);
      if (s.earned.type2) s.earned.type1 = true;
      var a = raw.active;
      if (a && typeof a === 'object' && SPEC[a.id] && !s.earned[a.id]) {
        if (!(a.id === 'type2' && !s.earned.type1)) {
          var spec = SPEC[a.id];
          var elapsed = Number(a.elapsed);
          if (!Number.isFinite(elapsed) || elapsed < 0) elapsed = 0;
          if (elapsed >= spec.seconds) {
            s.earned[a.id] = true;
            if (a.id === 'type2') s.earned.type1 = true;
          } else {
            s.active = {
              id: a.id,
              elapsed: elapsed,
              quip: typeof a.quip === 'string' && a.quip ? String(a.quip).slice(0, 160) : quipFor(a.id, 0),
            };
          }
        }
      }
    }
    live = s;
    if (built) paint();
    return clone(s);
  }

  function snapshot() {
    var active = null;
    if (live.active && SPEC[live.active.id]) {
      var spec = SPEC[live.active.id];
      var cap = Math.max(0, spec.seconds - 0.05);
      var elapsed = Math.round(Math.max(0, Math.min(cap, live.active.elapsed)) * 10) / 10;
      active = { id: live.active.id, elapsed: elapsed, quip: live.active.quip || quipFor(live.active.id, 0) };
    }
    return {
      v: 1,
      earned: { type1: !!live.earned.type1, type2: !!live.earned.type2 },
      active: active,
    };
  }

  function serialize() {
    return engaged ? snapshot() : null;
  }

  function officeCtx() {
    if (!bridge) return readCtx(null);
    var morale = null;
    try {
      var m = bridge.morale();
      if (Number.isFinite(m)) morale = m;
    } catch (e) { morale = null; }
    return readCtx({
      cash: bridge.cash(),
      team: bridge.team(),
      morale: morale,
    });
  }

  function styles() {
    if (document.getElementById('soc2-style')) return;
    var css = document.createElement('style');
    css.id = 'soc2-style';
    css.textContent = [
      '#soc2-medals{display:inline-flex;align-items:center;gap:5px;pointer-events:auto;}',
      '#soc2-medals .soc2-kicker{font-size:9px;font-weight:800;letter-spacing:0.14em;color:#fcd34d;}',
      '.soc2-medal{width:22px;height:22px;border-radius:50%;border:1px solid rgba(255,255,255,0.22);background:rgba(255,255,255,0.05);color:#6e7681;font:800 10px/1 inherit;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;}',
      '.soc2-medal.on{color:#04210c;background:radial-gradient(circle at 35% 30%,#d1fae5,#3FB950 58%,#166534);border-color:#bbf7d0;box-shadow:0 0 0 2px rgba(63,185,80,0.28),0 0 12px rgba(63,185,80,0.45);}',
      '.soc2-medal.on.type2{color:#2a1b04;background:radial-gradient(circle at 35% 30%,#fde68a,#f59e0b 58%,#b45309);border-color:#fde68a;box-shadow:0 0 0 2px rgba(252,211,77,0.3),0 0 12px rgba(252,211,77,0.45);}',
      '.soc2-medal.live{color:#fcd34d;border-color:#fcd34d;box-shadow:0 0 0 2px rgba(252,211,77,.28);}',
      '.soc2-medal.pop{animation:soc2pop .7s cubic-bezier(.2,.9,.3,1.25);}',
      '@keyframes soc2pop{0%{transform:scale(.6)}55%{transform:scale(1.18)}100%{transform:scale(1)}}',
      '#soc2-panel{display:flex;flex-direction:column;gap:8px;}',
      '#soc2-panel .soc2-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;}',
      '#soc2-panel .soc2-mult{font-size:11px;font-weight:800;color:#7ee787;font-variant-numeric:tabular-nums;}',
      '.soc2-audit{display:flex;flex-direction:column;gap:4px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.08);}',
      '.soc2-audit-h{display:flex;align-items:center;gap:8px;min-width:0;}',
      '.soc2-audit-h > div{min-width:0;}',
      '.soc2-name{font-size:12px;font-weight:800;color:#E6EDF3;}',
      '.soc2-meta,.soc2-status{font-size:11px;line-height:1.35;color:#7D8590;overflow-wrap:anywhere;}',
      '.soc2-status{color:#cdd5df;}',
      '.soc2-audit.earned .soc2-status{color:#7ee787;}',
      '.soc2-audit.paused .soc2-status{color:#fcd34d;}',
      '.soc2-bar{height:10px;border-radius:99px;background:rgba(255,255,255,0.14);overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06);}',
      '.soc2-bar-fill{height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#1f6f3a,#3FB950);}',
      '.soc2-bar.paused .soc2-bar-fill{background:linear-gradient(90deg,#92400e,#fbbf24);}',
      '.soc2-btn{display:flex;align-items:center;justify-content:space-between;width:100%;box-sizing:border-box;min-height:44px;margin-top:2px;background:rgba(63,185,80,0.1);border:1px solid rgba(63,185,80,0.38);color:#E6EDF3;border-radius:6px;padding:8px 10px;font-weight:700;font-size:12px;font-family:inherit;cursor:pointer;text-align:left;}',
      '.soc2-btn[hidden],.soc2-bar[hidden]{display:none !important;}',
      '.soc2-btn:hover:not(:disabled){background:rgba(63,185,80,0.2);border-color:rgba(63,185,80,0.6);}',
      '.soc2-btn:disabled{opacity:.72;cursor:not-allowed;background:rgba(255,255,255,0.03);border-color:rgba(255,255,255,0.12);color:#9aa4af;}',
      '#soc2-quip{margin:0;font-size:11px;line-height:1.4;color:#fcd34d;font-style:italic;}',
      '#soc2-earn{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:0;}',
      '#soc2-earn.on{animation:soc2fade 2.6s ease forwards;}',
      '#soc2-earn .card{background:rgba(8,10,18,.94);border:1px solid rgba(63,185,80,.45);border-radius:14px;padding:18px 22px;text-align:center;box-shadow:0 18px 50px rgba(0,0,0,.5);min-width:220px;}',
      '#soc2-earn.on .card{animation:soc2card .55s cubic-bezier(.2,.9,.3,1.25);}',
      '#soc2-earn .big{width:54px;height:54px;font-size:18px;margin:0 auto 8px;cursor:default;}',
      '#soc2-earn .t{font-weight:800;font-size:16px;color:#E6EDF3;}',
      '#soc2-earn .s{margin-top:4px;font-size:12px;color:#7ee787;font-weight:700;}',
      '#soc2-earn .q{margin-top:6px;font-size:12px;color:#fcd34d;font-style:italic;}',
      '@keyframes soc2fade{0%{opacity:0}12%{opacity:1}72%{opacity:1}100%{opacity:0}}',
      '@keyframes soc2card{0%{transform:scale(.82) translateY(10px)}100%{transform:scale(1) translateY(0)}}',
      '@media (max-width:900px){#soc2-medals,#soc2-medal-sep{display:none !important;}}',
      '@media (prefers-reduced-motion:reduce){#soc2-earn.on,#soc2-earn.on .card,.soc2-medal.pop{animation:none;}}',
    ].join('');
    document.head.appendChild(css);
  }

  function medal(id, short) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'soc2-medal' + (id === 'type2' ? ' type2' : '');
    b.id = 'soc2-medal-' + id;
    b.textContent = short;
    b.addEventListener('click', function () {
      var panel = document.getElementById('soc2-panel');
      if (panel && panel.scrollIntoView) panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    return b;
  }

  function build() {
    if (built || !document.getElementById('left-panel')) return;
    styles();
    var bar = document.getElementById('status-bar');
    if (bar && !document.getElementById('soc2-medals')) {
      var wrap = document.createElement('span');
      wrap.id = 'soc2-medals';
      var kick = document.createElement('span');
      kick.className = 'soc2-kicker';
      kick.textContent = 'SOC';
      wrap.appendChild(kick);
      wrap.appendChild(medal('type1', 'I'));
      wrap.appendChild(medal('type2', 'II'));
      var sep = document.createElement('span');
      sep.className = 'sep';
      sep.id = 'soc2-medal-sep';
      sep.textContent = '|';
      bar.appendChild(sep);
      bar.appendChild(wrap);
    }
    var panel = document.createElement('div');
    panel.id = 'soc2-panel';
    panel.className = 'panel';
    panel.innerHTML = [
      '<div class="soc2-head"><div class="panel-title" style="margin:0">🛡️ SOC 2</div><div class="soc2-mult" id="soc2-mult">Deals ×1.00</div></div>',
      auditHtml('type1', 'SOC 2 Type I'),
      auditHtml('type2', 'SOC 2 Type II'),
      '<p id="soc2-quip">screenshot of MFA enabled</p>',
    ].join('');
    var anchor = document.getElementById('office-panel');
    if (anchor) anchor.insertAdjacentElement('beforebegin', panel);
    else document.getElementById('left-panel').appendChild(panel);
    panel.querySelector('#soc2-type1-btn').addEventListener('click', function () { begin('type1'); });
    panel.querySelector('#soc2-type2-btn').addEventListener('click', function () { begin('type2'); });
    var earn = document.createElement('div');
    earn.id = 'soc2-earn';
    earn.setAttribute('aria-hidden', 'true');
    earn.innerHTML = '<div class="card"><div class="soc2-medal big" id="soc2-earn-medal">I</div><div class="t" id="soc2-earn-title"></div><div class="s" id="soc2-earn-sub"></div><div class="q" id="soc2-earn-quip"></div></div>';
    document.body.appendChild(earn);
    built = true;
  }

  function auditHtml(id, name) {
    return '<div class="soc2-audit" id="soc2-' + id + '">' +
      '<div class="soc2-audit-h"><span class="soc2-medal' + (id === 'type2' ? ' type2' : '') + '" id="soc2-pip-' + id + '">' + SPEC[id].short + '</span>' +
      '<div><div class="soc2-name">' + name + '</div><div class="soc2-meta" id="soc2-meta-' + id + '"></div></div></div>' +
      '<div class="soc2-bar" id="soc2-bar-' + id + '" hidden><div class="soc2-bar-fill" id="soc2-fill-' + id + '"></div></div>' +
      '<div class="soc2-status" id="soc2-line-' + id + '"></div>' +
      '<button type="button" class="soc2-btn" id="soc2-' + id + '-btn"></button></div>';
  }

  function paint() {
    if (!built) return;
    var v = view(live, officeCtx());
    var mult = document.getElementById('soc2-mult');
    if (mult) mult.textContent = 'Deals ' + multLabel(v.multiplier);
    var kick = document.querySelector('#soc2-medals .soc2-kicker');
    if (kick) {
      var activeRow = v.type1.status === 'running' || v.type1.status === 'paused' ? v.type1
        : (v.type2.status === 'running' || v.type2.status === 'paused' ? v.type2 : null);
      kick.textContent = activeRow ? ('SOC ' + Math.round(activeRow.progress * 100) + '%') : 'SOC';
    }
    var quip = document.getElementById('soc2-quip');
    if (quip) quip.textContent = v.quip;
    paintRow(v.type1);
    paintRow(v.type2);
  }

  function paintRow(row) {
    var rootEl = document.getElementById('soc2-' + row.id);
    if (!rootEl) return;
    rootEl.classList.toggle('earned', row.status === 'earned');
    rootEl.classList.toggle('paused', row.status === 'paused');
    rootEl.classList.toggle('running', row.status === 'running');
    var meta = document.getElementById('soc2-meta-' + row.id);
    if (meta) meta.textContent = row.meta;
    var line = document.getElementById('soc2-line-' + row.id);
    if (line) line.textContent = row.line;
    var bar = document.getElementById('soc2-bar-' + row.id);
    var fill = document.getElementById('soc2-fill-' + row.id);
    var showBar = row.status === 'running' || row.status === 'paused';
    if (bar) {
      bar.hidden = !showBar;
      bar.classList.toggle('paused', row.status === 'paused');
    }
    if (fill) {
      var pct = row.progress * 100;
      if (row.status === 'running' && pct < 8) pct = 8;
      fill.style.width = Math.round(pct * 10) / 10 + '%';
    }
    var btn = document.getElementById('soc2-' + row.id + '-btn');
    if (btn) {
      var showBtn = row.status === 'ready' || row.status === 'locked';
      btn.hidden = !showBtn;
      btn.disabled = row.status !== 'ready';
      btn.textContent = row.button || '';
      btn.title = row.title;
    }
    [document.getElementById('soc2-medal-' + row.id), document.getElementById('soc2-pip-' + row.id)].forEach(function (el) {
      if (!el) return;
      el.classList.toggle('on', row.status === 'earned');
      el.classList.toggle('live', row.status === 'running' || row.status === 'paused');
      el.title = row.title;
      el.setAttribute('aria-label', row.title);
    });
  }

  function begin(id) {
    if (!bridge) return;
    var ctx = officeCtx();
    ctx.quipIndex = Math.floor(Math.random() * (QUIPS[id] || QUIPS.type1).length);
    var result = start(live, id, ctx);
    if (!result.ok) {
      if (bridge.toast) bridge.toast(result.reasons[0] || 'Not yet');
      paint();
      return;
    }
    if (!bridge.spend(result.cost)) {
      if (bridge.toast) bridge.toast('Need ' + money(result.cost) + ' in the bank');
      return;
    }
    live = result.state;
    if (bridge.save) bridge.save();
    paint();
  }

  function celebrate(id, quip) {
    var spec = SPEC[id];
    var medalEl = document.getElementById('soc2-medal-' + id);
    if (medalEl) {
      medalEl.classList.remove('pop');
      void medalEl.offsetWidth;
      medalEl.classList.add('pop');
    }
    var overlay = document.getElementById('soc2-earn');
    if (overlay) {
      var badge = document.getElementById('soc2-earn-medal');
      if (badge) {
        badge.textContent = spec.short;
        badge.className = 'soc2-medal big on' + (id === 'type2' ? ' type2' : '');
      }
      document.getElementById('soc2-earn-title').textContent = spec.label;
      document.getElementById('soc2-earn-sub').textContent = 'Enterprise deals ' + multLabel(revenueMult());
      document.getElementById('soc2-earn-quip').textContent = quip || quipFor(id, 0);
      overlay.classList.remove('on');
      void overlay.offsetWidth;
      overlay.classList.add('on');
    }
    var msg = '🛡️ ' + spec.label + ' earned. Deals ' + multLabel(revenueMult()) + '. ' + (quip || quipFor(id, 0));
    if (bridge && bridge.toast) bridge.toast(msg);
    if (bridge && bridge.feed) bridge.feed(msg);
    if (bridge && bridge.confetti) bridge.confetti();
  }

  function attach(next) {
    bridge = next || null;
    if (!bridge || !document || !document.getElementById) return;
    build();
    engaged = true;
    paint();
  }

  function tickLive(dt) {
    if (!engaged) return;
    paintAcc += Number(dt) || 0;
    var moved = false;
    if (live.active) {
      var result = tick(live, dt, officeCtx());
      live = result.state;
      if (result.earned) {
        celebrate(result.earned, result.quip);
        if (bridge && bridge.save) bridge.save();
      }
      moved = true;
    }
    if (moved || paintAcc >= 0.4) {
      paintAcc = 0;
      paint();
    }
  }

  root.TycoonSoc2 = {
    TYPE1: TYPE1,
    TYPE2: TYPE2,
    QUIPS: QUIPS,
    fresh: fresh,
    hydrate: hydrate,
    snapshot: snapshot,
    serialize: serialize,
    revenueMult: revenueMult,
    canStart: canStart,
    start: start,
    tick: tick,
    view: view,
    attach: attach,
    tickLive: tickLive,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
