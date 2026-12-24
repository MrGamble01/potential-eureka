/* Startup Tycoon desk events.
   Four rare cards with a choice. Effects are numbers the page applies.
   The cooldown lives in tycoon-desk-v1 and never touches the game save. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TycoonDesk = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var KEY = 'tycoon-desk-v1';
  var FIRST_MS = 120000;
  var GAP_MIN = 180000;
  var GAP_MAX = 360000;
  var RETRY_MS = 20000;

  var EVENTS = [
    {
      id: 'outage',
      title: '2 AM outage',
      body: 'The deploy is on fire and you are in socks. The pager will not stop.',
      choices: [
        { id: 'rollback', label: 'Roll it back', cash: -150, morale: -3, line: 'Rolled the 2 AM deploy back. The socks stayed on.' },
        { id: 'morning', label: 'Leave it till 9', cash: -80, morale: -8, line: 'The outage waited for standup. So did the customers.' }
      ]
    },
    {
      id: 'poach',
      needs: 'engineers',
      title: 'Senior engineer poached',
      body: 'A rival slipped a term sheet under your best engineer\'s keyboard.',
      choices: [
        { id: 'match', label: 'Match the offer', cash: -250, morale: 3, line: 'You matched the offer. They stayed, and asked for a monitor.' },
        { id: 'wave', label: 'Wave from the door', cash: 0, morale: -8, slow: 0.7, slowSec: 45, line: 'They stayed for the snacks. The team is rattled for a bit.' }
      ]
    },
    {
      id: 'clone',
      title: 'Competitor shipped your feature',
      body: 'Their launch tweet is your roadmap, with better kerning.',
      choices: [
        { id: 'blog', label: 'Ship the blog post', cash: 120, morale: -2, line: 'The blog post went out. So did their screenshot of it.' },
        { id: 'rename', label: 'Rename it overnight', cash: -40, morale: 2, line: 'It is a platform now. They shipped a feature.' }
      ]
    },
    {
      id: 'hn',
      title: 'Front page of Hacker News',
      body: 'Show HN: we made the thing. Four hundred comments, twelve of them kind.',
      choices: [
        { id: 'ride', label: 'Ride the thread', cash: 400, morale: 6, line: 'Hacker News sent strangers. Some of them paid.' },
        { id: 'reply', label: 'Reply to all of them', cash: 700, morale: -4, line: 'You replied to every comment. The deploy can wait.' }
      ]
    }
  ];

  function find(id) {
    for (var i = 0; i < EVENTS.length; i++) if (EVENTS[i].id === id) return EVENTS[i];
    return null;
  }

  function effect(id, choiceId) {
    var ev = find(id);
    if (!ev) return null;
    var ch = null;
    for (var i = 0; i < ev.choices.length; i++) if (ev.choices[i].id === choiceId) ch = ev.choices[i];
    if (!ch) return null;
    return {
      id: ev.id,
      choice: ch.id,
      cash: ch.cash,
      morale: ch.morale,
      slow: ch.slow || 1,
      slowSec: ch.slowSec || 0,
      line: ch.line
    };
  }

  function eligible(engineers) {
    var out = [];
    for (var i = 0; i < EVENTS.length; i++) {
      if (EVENTS[i].needs === 'engineers' && !(engineers > 0)) continue;
      out.push(EVENTS[i]);
    }
    return out;
  }

  function pick(rng, engineers) {
    var pool = eligible(engineers);
    var n = Math.floor(Number(rng()) * pool.length);
    if (n < 0) n = 0;
    if (n >= pool.length) n = pool.length - 1;
    return pool[n];
  }

  function gap(rng) {
    return GAP_MIN + Number(rng()) * (GAP_MAX - GAP_MIN);
  }

  function canPay(cash, fx) {
    if (!fx) return false;
    return !(fx.cash < 0 && cash + fx.cash < 0);
  }

  function createRun(opts) {
    opts = opts || {};
    var rng = opts.rng || Math.random;
    var now = opts.now || function () { return Date.now(); };
    var nextAt = opts.nextAt != null ? opts.nextAt : now() + FIRST_MS;
    var open = null;
    return {
      nextAt: function () { return nextAt; },
      current: function () { return open; },
      tick: function (ctx) {
        ctx = ctx || {};
        if (open) return null;
        if (ctx.busy) {
          if (now() >= nextAt) nextAt = now() + RETRY_MS;
          return null;
        }
        if (now() < nextAt) return null;
        open = pick(rng, ctx.engineers || 0);
        nextAt = now() + gap(rng);
        return open;
      },
      take: function (choiceId) {
        if (!open) return null;
        var fx = effect(open.id, choiceId);
        if (!fx) return null;
        open = null;
        return fx;
      },
      dismiss: function () {
        if (!open) return false;
        open = null;
        return true;
      }
    };
  }

  function readNext(store, now) {
    try {
      var raw = store.getItem(KEY);
      if (!raw) return now + FIRST_MS;
      var data = JSON.parse(raw);
      if (data && typeof data.nextAt === 'number' && isFinite(data.nextAt)) return data.nextAt;
    } catch (e) { /* a bad sidecar just waits the normal first gap */ }
    return now + FIRST_MS;
  }

  function writeNext(store, nextAt) {
    try { store.setItem(KEY, JSON.stringify({ nextAt: nextAt })); } catch (e) { /* private mode still plays */ }
  }

  var run = null;
  var host = null;
  var rootEl = null;
  var store = null;

  function paint(ev) {
    if (!rootEl) return;
    if (!ev) {
      rootEl.innerHTML = '';
      rootEl.style.display = 'none';
      rootEl.classList.remove('open');
      return;
    }
    rootEl.style.display = 'block';
    rootEl.classList.add('open');
    var buttons = '';
    for (var i = 0; i < ev.choices.length; i++) {
      var c = ev.choices[i];
      var primary = i === 0;
      buttons += '<button type="button" data-desk="' + c.id + '" style="font-family:inherit;font-weight:800;font-size:12px;padding:8px 14px;border-radius:8px;cursor:pointer;' +
        (primary
          ? 'background:rgba(63,185,80,.12);border:1px solid rgba(63,185,80,.5);color:#3FB950'
          : 'background:rgba(255,255,255,.05);border:1px solid #30363D;color:#C9D1D9') +
        '">' + c.label + '</button>';
    }
    rootEl.innerHTML =
      '<div style="background:#0D1117;border:1px solid #30363D;border-radius:12px;padding:14px 16px;max-width:min(420px,calc(100vw - 24px));text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.55);color:#E6EDF3;font-size:13px;line-height:1.5">' +
        '<div style="font-weight:800;color:#67e8f9;margin-bottom:4px">' + ev.title + '</div>' +
        '<div>' + ev.body + '</div>' +
        '<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:10px">' + buttons + '</div>' +
        '<div data-desk-note style="color:#7D8590;font-size:11px;margin-top:6px;min-height:1em"></div>' +
      '</div>';
  }

  function choose(choiceId) {
    if (!run || !host || !run.current()) return;
    var preview = effect(run.current().id, choiceId);
    if (!preview) return;
    if (!canPay(host.cash(), preview)) {
      var note = rootEl && rootEl.querySelector('[data-desk-note]');
      if (note) note.textContent = 'Need $' + Math.ceil(-(host.cash() + preview.cash)) + ' more';
      return;
    }
    var fx = run.take(choiceId);
    if (!fx) return;
    if (fx.cash) host.grant(fx.cash);
    if (fx.morale) host.morale(fx.morale, fx.line);
    if (fx.slow && fx.slow !== 1) host.slow(fx.slow, fx.slowSec);
    host.note(fx.line);
    writeNext(store, run.nextAt());
    paint(null);
  }

  function onKey(e) {
    if (!run || !run.current()) return;
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    run.dismiss();
    writeNext(store, run.nextAt());
    paint(null);
  }

  function attach(opts) {
    opts = opts || {};
    host = {
      busy: opts.busy || function () { return false; },
      engineers: opts.engineers || function () { return 0; },
      cash: opts.cash || function () { return 0; },
      grant: opts.grant || function () {},
      morale: opts.morale || function () {},
      slow: opts.slow || function () {},
      note: opts.note || function () {}
    };
    store = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : { getItem: function () { return null; }, setItem: function () {} });
    var now = opts.now || function () { return Date.now(); };
    run = createRun({
      rng: opts.rng || Math.random,
      now: now,
      nextAt: readNext(store, now())
    });
    if (!rootEl && typeof document !== 'undefined') {
      rootEl = document.createElement('div');
      rootEl.id = 'desk-event';
      rootEl.setAttribute('role', 'dialog');
      rootEl.setAttribute('aria-modal', 'true');
      rootEl.setAttribute('aria-label', 'Office event');
      rootEl.style.cssText = 'display:none;position:fixed;top:84px;left:50%;transform:translateX(-50%);z-index:280;width:min(420px,calc(100vw - 24px))';
      document.body.appendChild(rootEl);
      rootEl.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-desk]') : null;
        if (!btn) return;
        choose(btn.getAttribute('data-desk'));
      });
      window.addEventListener('keydown', onKey, true);
    }
  }

  function tick() {
    if (!run || !host) return;
    var before = run.nextAt();
    var ev = run.tick({ busy: !!host.busy(), engineers: host.engineers() });
    if (ev) paint(ev);
    if (run.nextAt() !== before) writeNext(store, run.nextAt());
  }

  return {
    KEY: KEY,
    FIRST_MS: FIRST_MS,
    GAP_MIN: GAP_MIN,
    GAP_MAX: GAP_MAX,
    EVENTS: EVENTS,
    effect: effect,
    pick: pick,
    canPay: canPay,
    createRun: createRun,
    readNext: readNext,
    attach: attach,
    tick: tick
  };
});
