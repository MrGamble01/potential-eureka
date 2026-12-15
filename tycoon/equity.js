/* Funding dilution for Startup Tycoon.
   Seed, Series A, and Series B (plus the existing pre-seed) sell a
   fixed slice of what the founder still owns. A round priced under
   the previous post-money is a down round. */
(function (root) {
  var ROUNDS = [
    { id: 'preseed', label: 'Pre-seed', sold: 0.05 },
    { id: 'seed', label: 'Seed', sold: 0.10 },
    { id: 'a', label: 'Series A', sold: 0.20 },
    { id: 'b', label: 'Series B', sold: 0.15 }
  ];
  var DOWN_MORALE = -12;
  var KEY = 'tycoon-equity-v1';

  function clamp01(n) {
    var x = Number(n);
    if (!Number.isFinite(x)) return 1;
    if (x < 0) return 0;
    if (x > 1) return 1;
    return x;
  }

  function roundAt(index) {
    var i = Number(index);
    if (!Number.isInteger(i) || i < 0 || i >= ROUNDS.length) return null;
    return ROUNDS[i];
  }

  function ownershipAfter(count) {
    var own = 1;
    var n = Math.max(0, Math.min(ROUNDS.length, Number(count) || 0));
    for (var i = 0; i < n; i++) own *= (1 - ROUNDS[i].sold);
    return own;
  }

  function priceRound(own, prevPost, preMoney, raiseAmount, sold) {
    var pre = Math.max(0, Math.round(Number(preMoney) || 0));
    var raise = Math.max(0, Math.round(Number(raiseAmount) || 0));
    var fraction = Number(sold);
    if (!Number.isFinite(fraction)) fraction = 0;
    fraction = Math.min(0.9, Math.max(0, fraction));
    var before = clamp01(own);
    var after = before * (1 - fraction);
    var previous = Math.max(0, Math.round(Number(prevPost) || 0));
    var down = previous > 0 && pre < previous;
    return {
      pre: pre,
      post: pre + raise,
      sold: fraction,
      ownBefore: before,
      ownAfter: after,
      given: before - after,
      down: down,
      morale: down ? DOWN_MORALE : 0
    };
  }

  function fresh(index) {
    var count = Math.max(0, Math.min(ROUNDS.length, Number(index) || 0));
    return { index: count, own: ownershipAfter(count), lastPost: 0, downs: 0 };
  }

  function readStore(store) {
    try {
      var raw = store.getItem(KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return null;
      var index = Number(data.index);
      if (!Number.isInteger(index) || index < 0 || index > ROUNDS.length) return null;
      return {
        index: index,
        own: clamp01(data.own),
        lastPost: Math.max(0, Math.round(Number(data.lastPost) || 0)),
        downs: Math.max(0, Math.round(Number(data.downs) || 0))
      };
    } catch (err) {
      return null;
    }
  }

  function writeStore(store, state) {
    try { store.setItem(KEY, JSON.stringify(state)); } catch (err) { /* the round still happened */ }
  }

  function clearStore(store) {
    try { store.removeItem(KEY); } catch (err) { /* nothing else is touched */ }
  }

  function hydrate(store, index) {
    var saved = readStore(store);
    var count = Math.max(0, Math.min(ROUNDS.length, Number(index) || 0));
    if (saved && saved.index === count) return saved;
    return fresh(count);
  }

  function record(store, input) {
    var index = Number(input && input.index);
    var round = roundAt(index - 1);
    if (!round) return null;
    var state = hydrate(store, index - 1);
    var priced = priceRound(state.own, state.lastPost, input.preMoney, input.amount, round.sold);
    var next = {
      index: index,
      own: priced.ownAfter,
      lastPost: priced.post,
      downs: state.downs + (priced.down ? 1 : 0)
    };
    writeStore(store, next);
    return {
      round: round,
      priced: priced,
      state: next,
      morale: priced.morale
    };
  }

  function pct(fraction) {
    var n = Math.round(clamp01(fraction) * 1000) / 10;
    return (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1)) + '%';
  }

  function readout(state, nextIndex) {
    var own = state ? state.own : 1;
    var lines = ['You own ' + pct(own) + '.'];
    var upcoming = roundAt(nextIndex);
    if (upcoming) {
      var keep = own * (1 - upcoming.sold);
      lines.push(upcoming.label + ' sells ' + pct(upcoming.sold) + '. You would keep ' + pct(keep) + '.');
    } else if (nextIndex >= ROUNDS.length) {
      lines.push('Every round is closed.');
    }
    if (state && state.downs > 0) lines.push('A down round already hit morale.');
    return lines.join(' ');
  }

  function attach(opts) {
    if (typeof document === 'undefined') return;
    var options = opts || {};
    var panel = options.panel || document.getElementById('funding-panel');
    if (!panel) return;
    var node = document.getElementById('equity-readout');
    if (!node) {
      node = document.createElement('div');
      node.id = 'equity-readout';
      node.style.cssText = 'font-size:12px;line-height:1.45;color:#c4d3dd;margin:0 0 8px;padding:8px 10px;border-radius:8px;background:rgba(34,211,238,0.08);border:1px solid rgba(34,211,238,0.28)';
      var title = panel.querySelector('.panel-title');
      if (title && title.nextSibling) panel.insertBefore(node, title.nextSibling);
      else panel.appendChild(node);
    }
    function store() {
      return options.storage || root.localStorage;
    }
    function paint() {
      var index = typeof options.roundIndex === 'function' ? options.roundIndex() : 0;
      var state = hydrate(store(), index);
      node.textContent = readout(state, index);
      node.style.borderColor = state.downs > 0 ? 'rgba(248,81,73,0.55)' : 'rgba(34,211,238,0.28)';
    }
    root.TycoonEquity.paint = paint;
    root.TycoonEquity.reset = function () {
      clearStore(store());
      paint();
    };
    root.TycoonEquity.onRaise = function (input) {
      var result = record(store(), input || {});
      paint();
      return result;
    };
    paint();
  }

  var api = {
    KEY: KEY,
    ROUNDS: ROUNDS,
    DOWN_MORALE: DOWN_MORALE,
    roundAt: roundAt,
    ownershipAfter: ownershipAfter,
    priceRound: priceRound,
    hydrate: hydrate,
    record: record,
    clearStore: clearStore,
    pct: pct,
    readout: readout,
    attach: attach
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TycoonEquity = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
