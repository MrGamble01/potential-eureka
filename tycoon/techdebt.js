/* Tech debt for Startup Tycoon.
   Shipping adds debt. A burst of ships adds more. Paying it down
   spends engineer time. Left alone, the debt rolls outages that
   drop customers, cash, and the deal price. Old saves omit
   `techDebt` and hydrate to a clean meter that does not bill
   ships the office already made. Beagle Sim never calls attach(). */
(function (root) {
  var SHIP_DEBT = 1.6;
  var RUSH_EXTRA = 0.9;
  var RUSH_AT = 4;
  var RUSH_WINDOW = 20;
  var PAY_PER_ENG = 0.45;
  var PAY_WORK = 0.55;
  var OUTAGE_FLOOR = 30;
  var OUTAGE_AT_MAX = 0.02;
  var USER_FRAC = 0.12;
  var CASH_FRAC = 0.08;
  var DEAL_HIT = 0.7;
  var OUTAGE_SECS = 18;
  var DEBT_MAX = 100;
  var QUIP = 'the TODO comments unionized';

  var live = fresh();
  var engaged = false;
  var bridge = null;
  var paintAcc = 0;
  var built = false;

  function fresh() {
    return { v: 1, debt: 0, paying: false, penalty: 0, seen: null, window: [] };
  }

  function clamp(n) {
    var v = Number(n);
    if (!Number.isFinite(v) || v < 0) return 0;
    if (v > DEBT_MAX) return DEBT_MAX;
    return Math.round(v * 100) / 100;
  }

  function clone(state) {
    var src = state || fresh();
    var window = [];
    var ages = src.window || [];
    for (var i = 0; i < ages.length; i++) window.push(ages[i]);
    return {
      v: 1,
      debt: clamp(src.debt),
      paying: !!src.paying,
      penalty: Math.max(0, Number(src.penalty) || 0),
      seen: src.seen == null ? null : Math.max(0, Math.floor(Number(src.seen) || 0)),
      window: window,
    };
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function outageChancePerSec(debt) {
    var d = clamp(debt);
    if (d <= OUTAGE_FLOOR) return 0;
    var t = (d - OUTAGE_FLOOR) / (DEBT_MAX - OUTAGE_FLOOR);
    return t * t * OUTAGE_AT_MAX;
  }

  function outageHit(ctx) {
    var c = ctx || {};
    var users = Math.max(0, Math.floor(Number(c.users) || 0));
    var cash = Math.max(0, Math.floor(Number(c.cash) || 0));
    var revenue = Math.max(0, Math.floor(Number(c.revenue) || 0));
    var usersLost = users > 0 ? Math.min(users, Math.max(1, Math.floor(users * USER_FRAC))) : 0;
    return {
      users: usersLost,
      cash: Math.min(cash, Math.floor(cash * CASH_FRAC)),
      revenue: Math.min(revenue, Math.floor(revenue * CASH_FRAC)),
    };
  }

  function workMult(state) {
    var s = state ? clone(state) : live;
    return s.paying && s.debt > 0 ? PAY_WORK : 1;
  }

  function revenueMult(state) {
    var s = state ? clone(state) : live;
    return s.penalty > 0 ? DEAL_HIT : 1;
  }

  function noteShips(state, shipTotal, step) {
    var total = Math.max(0, Math.floor(Number(shipTotal) || 0));
    if (state.seen == null) {
      state.seen = total;
      return 0;
    }
    if (total < state.seen) {
      state.seen = total;
      state.window = [];
      return 0;
    }
    var added = total - state.seen;
    state.seen = total;
    var next = [];
    for (var i = 0; i < state.window.length; i++) {
      var age = state.window[i] + step;
      if (age >= 0 && age < RUSH_WINDOW) next.push(age);
    }
    var rush = added > 0 && next.length + added >= RUSH_AT;
    for (var n = 0; n < added && next.length < 12; n++) next.push(0);
    state.window = next;
    if (added <= 0) return 0;
    var gained = added * SHIP_DEBT + (rush ? added * RUSH_EXTRA : 0);
    state.debt = clamp(state.debt + gained);
    return gained;
  }

  function tick(state, dt, ctx) {
    var s = clone(state);
    var step = Math.min(Math.max(0, Number(dt) || 0), 1);
    var c = ctx || {};
    var gained = noteShips(s, c.ships, step);
    var cleared = false;
    if (s.paying && s.debt > 0 && step > 0) {
      var eng = Math.max(0, Math.floor(Number(c.engineers) || 0));
      s.debt = clamp(s.debt - eng * PAY_PER_ENG * step);
      if (s.debt <= 0) {
        s.debt = 0;
        s.paying = false;
        cleared = true;
      }
    }
    var hit = null;
    if (s.penalty > 0) {
      s.penalty = Math.max(0, s.penalty - step);
    } else if (step > 0) {
      var chance = Math.min(1, outageChancePerSec(s.debt) * step);
      var roll = typeof c.rng === 'function' ? c.rng() : Math.random();
      if (chance > 0 && roll < chance) {
        hit = outageHit(c);
        s.penalty = OUTAGE_SECS;
      }
    }
    return { state: s, gained: gained, hit: hit, cleared: cleared };
  }

  function setPaying(state, on) {
    var s = clone(state);
    s.paying = !!on && s.debt > 0;
    return s;
  }

  function oddsLabel(debt) {
    var p = outageChancePerSec(debt);
    if (p <= 0) return 'Outages quiet under 30';
    var every = 1 / p;
    if (every >= 3600) return 'Outage odds: rare';
    if (every >= 90) return 'Outage about every ' + Math.round(every / 60) + ' min';
    return 'Outage about every ' + Math.max(1, Math.round(every)) + 's';
  }

  function view(state, ctx) {
    var s = clone(state || live);
    var eng = ctx && Number.isFinite(Number(ctx.engineers)) ? Math.floor(Number(ctx.engineers)) : 0;
    var line;
    if (s.penalty > 0) line = 'Outage · deals ×' + DEAL_HIT.toFixed(2) + ' · ' + Math.ceil(s.penalty) + 's left';
    else if (s.paying && eng <= 0) line = 'Need an engineer on the clock to pay this down';
    else if (s.paying) line = 'Engineers are in the weeds · shipping ×' + PAY_WORK.toFixed(2);
    else if (s.debt <= 0) line = 'The backlog is a suggestion';
    else line = oddsLabel(s.debt);
    return {
      debt: round1(s.debt),
      percent: s.debt / DEBT_MAX,
      paying: s.paying,
      penalty: s.penalty,
      work: workMult(s),
      deals: revenueMult(s),
      chance: outageChancePerSec(s.debt),
      button: s.paying ? 'Back to shipping' : 'Pay it down',
      buttonOn: s.debt > 0,
      line: line,
      quip: QUIP,
      band: s.penalty > 0 || s.debt >= 60 ? 'hot' : (s.debt >= OUTAGE_FLOOR ? 'warm' : 'calm'),
    };
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return fresh();
    var debt = clamp(raw.debt);
    var penalty = Number(raw.penalty);
    if (!Number.isFinite(penalty) || penalty < 0) penalty = 0;
    if (penalty > OUTAGE_SECS) penalty = OUTAGE_SECS;
    var seen = null;
    if (raw.seen != null && raw.seen !== '') {
      seen = Math.max(0, Math.floor(Number(raw.seen) || 0));
    }
    var window = [];
    if (Array.isArray(raw.window)) {
      for (var i = 0; i < raw.window.length && window.length < 12; i++) {
        var age = Number(raw.window[i]);
        if (Number.isFinite(age) && age >= 0 && age < RUSH_WINDOW) window.push(age);
      }
    }
    return {
      v: 1,
      debt: debt,
      paying: !!raw.paying && debt > 0,
      penalty: penalty,
      seen: seen,
      window: window,
    };
  }

  function hydrate(raw) {
    live = normalize(raw);
    return snapshot();
  }

  function snapshot() {
    var window = [];
    for (var i = 0; i < live.window.length; i++) {
      var age = round1(live.window[i]);
      if (age >= 0 && age < RUSH_WINDOW) window.push(age);
    }
    return {
      v: 1,
      debt: round1(live.debt),
      paying: !!live.paying && live.debt > 0,
      penalty: round1(live.penalty),
      seen: live.seen == null ? null : live.seen,
      window: window,
    };
  }

  function serialize() {
    return engaged ? snapshot() : null;
  }

  function officeCtx() {
    if (!bridge) return { ships: 0, engineers: 0, users: 0, cash: 0, revenue: 0 };
    function num(fn) {
      try {
        var v = fn();
        return Number.isFinite(v) ? v : 0;
      } catch (e) {
        return 0;
      }
    }
    return {
      ships: num(bridge.ships),
      engineers: num(bridge.engineers),
      users: num(bridge.users),
      cash: num(bridge.cash),
      revenue: num(bridge.revenue),
    };
  }

  function outageMessage(hit) {
    var bits = ['💥 Outage. ' + QUIP + '.'];
    if (hit.users) bits.push(hit.users + (hit.users === 1 ? ' customer left.' : ' customers left.'));
    if (hit.cash) bits.push('$' + hit.cash + ' gone.');
    bits.push('Deals ×' + DEAL_HIT.toFixed(2) + ' for ' + OUTAGE_SECS + 's.');
    return bits.join(' ');
  }

  function styles() {
    if (document.getElementById('debt-style')) return;
    var css = document.createElement('style');
    css.id = 'debt-style';
    css.textContent = [
      '#debt-chip{display:inline-flex;align-items:center;gap:6px;pointer-events:auto;border:0;background:transparent;color:#E6EDF3;font:inherit;font-weight:800;font-size:11px;padding:0;cursor:pointer;}',
      '#debt-chip.warm{color:#fcd34d;}',
      '#debt-chip.hot{color:#ffb4b0;}',
      '#debt-chip .debt-mini{width:28px;height:6px;border-radius:99px;background:rgba(255,255,255,0.16);overflow:hidden;}',
      '#debt-chip .debt-mini > span{display:block;height:100%;width:0;background:#3FB950;}',
      '#debt-chip.warm .debt-mini > span{background:#fbbf24;}',
      '#debt-chip.hot .debt-mini > span{background:#f85149;}',
      '#debt-panel{display:flex;flex-direction:column;gap:8px;}',
      '#debt-panel .debt-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;}',
      '#debt-pct{font-size:13px;font-weight:800;color:#7ee787;font-variant-numeric:tabular-nums;}',
      '#debt-panel.warm #debt-pct{color:#fcd34d;}',
      '#debt-panel.hot #debt-pct{color:#ffb4b0;}',
      '#debt-meta{margin:0;font-size:11px;line-height:1.35;color:#7D8590;}',
      '.debt-bar{height:10px;border-radius:99px;background:rgba(255,255,255,0.14);overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06);}',
      '#debt-fill{height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#1f6f3a,#3FB950);}',
      '#debt-panel.warm #debt-fill{background:linear-gradient(90deg,#92400e,#fbbf24);}',
      '#debt-panel.hot #debt-fill{background:linear-gradient(90deg,#7f1d1d,#f85149);}',
      '#debt-line{font-size:11px;line-height:1.35;color:#cdd5df;}',
      '#debt-panel.hot #debt-line{color:#ffb4b0;}',
      '#debt-pay{display:flex;align-items:center;justify-content:space-between;width:100%;box-sizing:border-box;min-height:44px;background:rgba(63,185,80,0.1);border:1px solid rgba(63,185,80,0.38);color:#E6EDF3;border-radius:6px;padding:8px 10px;font-weight:700;font-size:12px;font-family:inherit;cursor:pointer;text-align:left;}',
      '#debt-pay:hover:not(:disabled){background:rgba(63,185,80,0.2);border-color:rgba(63,185,80,0.6);}',
      '#debt-pay:disabled{opacity:.72;cursor:not-allowed;background:rgba(255,255,255,0.03);border-color:rgba(255,255,255,0.12);color:#9aa4af;}',
      '#debt-pay.paying{background:rgba(252,211,77,0.1);border-color:rgba(252,211,77,0.45);}',
      '#debt-quip{margin:0;font-size:11px;line-height:1.4;color:#fcd34d;font-style:italic;}',
      '#debt-outage{position:fixed;bottom:78px;left:50%;transform:translateX(-50%);z-index:40;pointer-events:none;max-width:min(440px,calc(100vw - 32px));box-sizing:border-box;background:rgba(40,8,8,0.94);border:1px solid rgba(248,81,73,0.7);color:#ffb4b0;border-radius:10px;padding:8px 14px;font-size:13px;font-weight:700;text-align:center;box-shadow:0 10px 28px rgba(0,0,0,0.4);}',
      '#debt-outage[hidden]{display:none !important;}',
      '@media (max-width:900px){#debt-chip,#debt-chip-sep{display:none !important;}#debt-outage{bottom:calc(132px + env(safe-area-inset-bottom, 0px));left:12px;transform:none;}}',
      '@media (prefers-reduced-motion:reduce){#debt-panel.hit{animation:none;}}',
    ].join('');
    document.head.appendChild(css);
  }

  function build() {
    if (built || !document || !document.getElementById) return;
    styles();
    var bar = document.getElementById('status-bar');
    if (bar) {
      var sep = document.createElement('span');
      sep.className = 'sep';
      sep.id = 'debt-chip-sep';
      sep.textContent = '|';
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.id = 'debt-chip';
      chip.title = 'Tech debt. Shipping fast fills it.';
      chip.innerHTML = '<span id="debt-chip-label">Debt 0</span><span class="debt-mini"><span id="debt-mini-fill"></span></span>';
      chip.addEventListener('click', function () {
        var panel = document.getElementById('debt-panel');
        if (panel && panel.scrollIntoView) panel.scrollIntoView({ block: 'nearest' });
      });
      bar.appendChild(sep);
      bar.appendChild(chip);
    }
    var panel = document.createElement('div');
    panel.id = 'debt-panel';
    panel.className = 'panel calm';
    panel.innerHTML = [
      '<div class="debt-head"><div class="panel-title" style="margin:0">📉 Tech debt</div><div id="debt-pct">0</div></div>',
      '<p id="debt-meta">Ships add it. Four ships inside 20s is a rush. Paying it down slows the team.</p>',
      '<div class="debt-bar" aria-hidden="true"><div id="debt-fill"></div></div>',
      '<div id="debt-line">The backlog is a suggestion</div>',
      '<button type="button" id="debt-pay">Pay it down</button>',
      '<p id="debt-quip">the TODO comments unionized</p>',
    ].join('');
    var soc = document.getElementById('soc2-panel');
    var anchor = document.getElementById('office-panel');
    if (soc) soc.insertAdjacentElement('afterend', panel);
    else if (anchor) anchor.insertAdjacentElement('beforebegin', panel);
    else document.getElementById('left-panel').appendChild(panel);
    panel.querySelector('#debt-pay').addEventListener('click', function () {
      live = setPaying(live, !live.paying);
      if (bridge && bridge.save) bridge.save();
      paint();
    });
    var banner = document.createElement('div');
    banner.id = 'debt-outage';
    banner.hidden = true;
    banner.setAttribute('role', 'status');
    document.body.appendChild(banner);
    built = true;
  }

  function paint() {
    if (!built) return;
    var v = view(live, officeCtx());
    var pct = Math.round(v.debt);
    var width = v.percent * 100;
    if (v.debt > 0 && width < 4) width = 4;
    var panel = document.getElementById('debt-panel');
    if (panel) panel.className = 'panel ' + v.band + (v.paying ? ' paying' : '');
    var num = document.getElementById('debt-pct');
    if (num) num.textContent = String(pct);
    var fill = document.getElementById('debt-fill');
    if (fill) fill.style.width = (Math.round(width * 10) / 10) + '%';
    var line = document.getElementById('debt-line');
    if (line) line.textContent = v.line;
    var quip = document.getElementById('debt-quip');
    if (quip) quip.textContent = v.quip;
    var btn = document.getElementById('debt-pay');
    if (btn) {
      btn.textContent = v.button;
      btn.disabled = !v.buttonOn;
      btn.classList.toggle('paying', v.paying);
      btn.title = v.paying ? 'Send the team back to features' : 'Engineers ship at ×0.55 while they pay this down';
    }
    var chip = document.getElementById('debt-chip');
    if (chip) {
      chip.className = v.band;
      var label = document.getElementById('debt-chip-label');
      if (label) label.textContent = v.penalty > 0 ? 'Outage' : ('Debt ' + pct);
      var mini = document.getElementById('debt-mini-fill');
      if (mini) mini.style.width = Math.round(width) + '%';
    }
    var banner = document.getElementById('debt-outage');
    if (banner) {
      banner.hidden = !(v.penalty > 0);
      if (v.penalty > 0) banner.textContent = '💥 Outage · ' + QUIP + ' · deals ×' + DEAL_HIT.toFixed(2);
    }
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
    var result = tick(live, dt, officeCtx());
    live = result.state;
    if (result.hit) {
      if (bridge && bridge.applyHit) bridge.applyHit(result.hit);
      var msg = outageMessage(result.hit);
      if (bridge && bridge.toast) bridge.toast(msg);
      if (bridge && bridge.feed) bridge.feed(msg);
      if (bridge && bridge.save) bridge.save();
    } else if (result.cleared) {
      if (bridge && bridge.toast) bridge.toast('📉 Tech debt cleared. Shipping speed is back.');
      if (bridge && bridge.save) bridge.save();
    }
    paintAcc += Number(dt) || 0;
    if (result.hit || result.gained > 0 || live.paying || live.penalty > 0 || paintAcc >= 0.4) {
      paintAcc = 0;
      paint();
    }
  }

  root.TycoonTechDebt = {
    SHIP_DEBT: SHIP_DEBT,
    RUSH_EXTRA: RUSH_EXTRA,
    RUSH_AT: RUSH_AT,
    RUSH_WINDOW: RUSH_WINDOW,
    PAY_PER_ENG: PAY_PER_ENG,
    PAY_WORK: PAY_WORK,
    OUTAGE_FLOOR: OUTAGE_FLOOR,
    OUTAGE_AT_MAX: OUTAGE_AT_MAX,
    USER_FRAC: USER_FRAC,
    CASH_FRAC: CASH_FRAC,
    DEAL_HIT: DEAL_HIT,
    OUTAGE_SECS: OUTAGE_SECS,
    QUIP: QUIP,
    fresh: fresh,
    hydrate: hydrate,
    snapshot: snapshot,
    serialize: serialize,
    outageChancePerSec: outageChancePerSec,
    outageHit: outageHit,
    workMult: workMult,
    revenueMult: revenueMult,
    tick: tick,
    setPaying: setPaying,
    view: view,
    attach: attach,
    tickLive: tickLive,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
