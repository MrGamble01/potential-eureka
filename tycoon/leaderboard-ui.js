/* Office leaderboard modal. Posts the live company valuation.
   The display name and client id stay in their own localStorage keys. */
(function (root) {
  var NAME_KEY = 'tycoon-board-name';
  var CLIENT_KEY = 'tycoon-board-client';
  var LAST_KEY = 'tycoon-board-last';
  var ENDPOINT = '/api/tycoon-leaderboard';

  function storage() {
    try { return root.localStorage; } catch (err) { return null; }
  }

  function readKey(key) {
    var store = storage();
    if (!store) return '';
    try { return store.getItem(key) || ''; } catch (err) { return ''; }
  }

  function writeKey(key, value) {
    var store = storage();
    if (!store) return;
    try { store.setItem(key, value); } catch (err) { /* private mode still plays */ }
  }

  function clientId() {
    var existing = readKey(CLIENT_KEY).trim().toLowerCase();
    var rules = root.TycoonLeaderboardScore;
    if (rules && rules.validateClientId(existing).ok) return existing;
    var id = '';
    if (root.crypto && root.crypto.randomUUID) id = root.crypto.randomUUID();
    else id = 'tb-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    id = id.toLowerCase();
    writeKey(CLIENT_KEY, id);
    return id;
  }

  function money(n, fmt) {
    var value = Number(n) || 0;
    if (typeof fmt === 'function') return '$' + fmt(value);
    try { return '$' + value.toLocaleString('en-US'); } catch (err) { return '$' + value; }
  }

  function ensureModal() {
    if (document.getElementById('tycoon-lb-modal')) return;
    var style = document.createElement('style');
    style.textContent = [
      '#tycoon-lb-modal{position:fixed;inset:0;z-index:420;display:none;align-items:center;justify-content:center;',
      'background:rgba(0,0,0,.78);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);padding:18px}',
      '#tycoon-lb-modal.open{display:flex}',
      '#tycoon-lb-modal .lb-panel{width:min(440px,100%);max-height:min(860px,calc(100vh - 36px));overflow:auto;',
      'background:rgba(13,17,23,.97);border:1px solid rgba(255,255,255,.12);border-radius:16px;',
      'box-shadow:0 20px 60px rgba(0,0,0,.6);padding:22px 22px 18px;color:#E6EDF3;text-align:left}',
      '#tycoon-lb-modal .lb-kicker{font-size:11px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#67e8f9}',
      '#tycoon-lb-modal h2{margin:4px 0 6px;font-size:26px;line-height:1.1}',
      '#tycoon-lb-modal .lb-sub{color:#7D8590;font-size:13px;line-height:1.45;margin-bottom:14px}',
      '#tycoon-lb-modal .lb-now{display:flex;justify-content:space-between;gap:12px;align-items:baseline;',
      'background:rgba(103,232,249,.08);border:1px solid rgba(103,232,249,.28);border-radius:10px;padding:10px 12px;margin-bottom:12px}',
      '#tycoon-lb-modal .lb-now span{color:#7D8590;font-size:12px;font-weight:700}',
      '#tycoon-lb-modal .lb-now strong{color:#67e8f9;font-size:22px;font-variant-numeric:tabular-nums}',
      '#tycoon-lb-modal label{display:block;font-size:12px;font-weight:800;color:#c4d3dd;margin-bottom:8px}',
      '#tycoon-lb-modal input{display:block;width:100%;box-sizing:border-box;margin-top:6px;background:#0d1117;',
      'border:1px solid rgba(255,255,255,.16);border-radius:8px;color:#E6EDF3;font:inherit;font-size:15px;padding:10px 12px}',
      '#tycoon-lb-modal input:focus{outline:2px solid rgba(103,232,249,.55);border-color:transparent}',
      '#tycoon-lb-modal .lb-actions{display:flex;gap:8px;margin:12px 0}',
      '#tycoon-lb-modal button{font-family:inherit;font-weight:800;font-size:14px;border-radius:8px;cursor:pointer;',
      'min-height:44px;padding:10px 14px;transition:transform 150ms ease-out}',
      '#tycoon-lb-modal button:active{transform:scale(0.97)}',
      '#tycoon-lb-modal button:focus-visible,#tycoon-lb-modal input:focus-visible{outline:2px solid #67e8f9;outline-offset:2px}',
      '@media (prefers-reduced-motion:reduce){#tycoon-lb-modal button{transition:none}#tycoon-lb-modal button:active{transform:none}}',
      '#tycoon-lb-modal .lb-submit{flex:1;color:#E6EDF3;border:1px solid rgba(63,185,80,.5);',
      'background:linear-gradient(135deg,rgba(63,185,80,.3),rgba(108,99,255,.3))}',
      '#tycoon-lb-modal .lb-ghost{color:#7D8590;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1)}',
      '#tycoon-lb-modal .lb-status{min-height:1.3em;font-size:13px;color:#fcd34d;margin-bottom:8px}',
      '#tycoon-lb-modal .lb-status.bad{color:#f85149}',
      '#tycoon-lb-modal ol{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}',
      '#tycoon-lb-modal li{display:grid;grid-template-columns:36px 1fr auto;gap:8px;align-items:center;',
      'padding:7px 8px;border-radius:8px;background:rgba(255,255,255,.03);font-variant-numeric:tabular-nums}',
      '#tycoon-lb-modal li.you{background:rgba(252,211,77,.14);outline:1px solid rgba(252,211,77,.55)}',
      '#tycoon-lb-modal .lb-rank{color:#7D8590;font-weight:800}',
      '#tycoon-lb-modal li.you .lb-rank{color:#fcd34d}',
      '#tycoon-lb-modal .lb-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '#tycoon-lb-modal .lb-val{font-weight:800;color:#3FB950}',
      '#tycoon-lb-modal .lb-empty{display:block;color:#7D8590;font-size:13px;padding:8px 2px;line-height:1.4}',
      '#tycoon-lb-modal .lb-close{width:100%;margin-top:12px}',
      '@media (max-width:640px){#tycoon-lb-modal{padding:10px}#tycoon-lb-modal .lb-actions{flex-direction:column}',
      '#tycoon-lb-modal h2{font-size:22px}}'
    ].join('');
    document.head.appendChild(style);
    var modal = document.createElement('div');
    modal.id = 'tycoon-lb-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Office leaderboard');
    modal.innerHTML = [
      '<div class="lb-panel">',
      '<div class="lb-kicker">This run</div>',
      '<h2>Office leaderboard</h2>',
      '<div class="lb-sub">The company valuation on the chip. Your best run stays. Top 20, and your row if you are further down.</div>',
      '<div class="lb-now"><span>This run</span><strong id="tycoon-lb-val">$0</strong></div>',
      '<label>Display name<input id="tycoon-lb-name" maxlength="16" autocomplete="nickname" placeholder="Ada"></label>',
      '<div class="lb-actions">',
      '<button type="button" class="lb-submit" id="tycoon-lb-submit">Submit to leaderboard</button>',
      '<button type="button" class="lb-ghost" id="tycoon-lb-refresh">Refresh</button>',
      '</div>',
      '<div class="lb-status" id="tycoon-lb-status" role="status"></div>',
      '<ol id="tycoon-lb-rows"></ol>',
      '<button type="button" class="lb-ghost lb-close" id="tycoon-lb-close">Close</button>',
      '</div>'
    ].join('');
    document.body.appendChild(modal);
  }

  function paint(rows, fmt) {
    var list = document.getElementById('tycoon-lb-rows');
    if (!list) return;
    if (!rows || !rows.length) {
      list.innerHTML = '<li class="lb-empty">No scores yet. Be the first name on the wall.</li>';
      return;
    }
    list.innerHTML = rows.map(function (row) {
      var cls = row.you ? ' class="you"' : '';
      var label = row.you ? row.name + ' (you)' : row.name;
      return '<li' + cls + '><span class="lb-rank">' + row.rank + '</span><span class="lb-name">' +
        escapeHtml(label) + '</span><span class="lb-val">' + escapeHtml(money(row.valuation, fmt)) + '</span></li>';
    }).join('');
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, function (ch) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
    });
  }

  function setStatus(text, bad) {
    var el = document.getElementById('tycoon-lb-status');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('bad', !!bad);
  }

  function messageFor(error) {
    if (error === 'profanity') return 'Pick a name you would say in the all-hands.';
    if (error === 'name') return 'Use 1–16 letters, numbers, spaces, or a hyphen.';
    if (error === 'valuation') return 'That valuation is outside what a run here can post.';
    if (error === 'rate') return 'Give it a few seconds before posting again.';
    if (error === 'unconfigured') return 'The leaderboard store is not connected on this deploy.';
    if (error === 'store') return 'The board could not save that just now.';
    return 'Could not reach the leaderboard.';
  }

  function attach(opts) {
    var options = opts || {};
    ensureModal();
    var modal = document.getElementById('tycoon-lb-modal');
    var nameInput = document.getElementById('tycoon-lb-name');
    var saved = readKey(NAME_KEY);
    if (saved && !nameInput.value) nameInput.value = saved;

    function currentValuation() {
      try {
        var n = typeof options.valuation === 'function' ? options.valuation() : 0;
        return Math.round(Number(n) || 0);
      } catch (err) { return 0; }
    }

    function showValue() {
      var el = document.getElementById('tycoon-lb-val');
      if (el) el.textContent = money(currentValuation(), options.fmt);
    }

    var opener = null;

    function open() {
      opener = document.activeElement;
      showValue();
      modal.classList.add('open');
      nameInput.focus();
      refresh();
    }

    function close() {
      modal.classList.remove('open');
      if (opener && document.contains(opener) && opener !== document.body) opener.focus();
      opener = null;
    }

    modal.addEventListener('click', function (event) {
      if (event.target === modal) close();
    });
    document.getElementById('tycoon-lb-close').addEventListener('click', close);
    root.addEventListener('keydown', function (event) {
      if (!modal.classList.contains('open')) return;
      var typing = event.target === nameInput;
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
        return;
      }
      if (event.key === 'Tab') {
        var nodes = modal.querySelectorAll('button, input, [href], [tabindex]:not([tabindex="-1"])');
        var list = Array.prototype.filter.call(nodes, function (node) {
          return !node.disabled && node.offsetParent !== null;
        });
        if (list.length) {
          var first = list[0];
          var last = list[list.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }
        return;
      }
      if (typing) event.stopPropagation();
    }, true);

    function bind(id) {
      var button = document.getElementById(id);
      if (!button || button.__lbBound) return;
      button.__lbBound = true;
      button.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        open();
      });
    }
    bind('open-leaderboard-btn');
    bind('win-leaderboard-btn');
    bind('ipo-leaderboard-btn');
    bind('valuation-chip');
    var chip = document.getElementById('valuation-chip');
    if (chip && !chip.__lbKeys) {
      chip.__lbKeys = true;
      chip.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        open();
      });
    }

    async function refresh(keepStatus) {
      showValue();
      try {
        var res = await fetch(ENDPOINT + '?me=' + encodeURIComponent(clientId()), { cache: 'no-store' });
        var data = await res.json();
        if (!res.ok) {
          setStatus(messageFor(data && data.error), true);
          return;
        }
        paint(data.rows, options.fmt);
        if (keepStatus) return;
        if (data.you && !data.you.inTop) setStatus('You are ranked ' + data.you.rank + ', under the top 20.', false);
        else setStatus('', false);
      } catch (err) {
        setStatus(messageFor('network'), true);
      }
    }

    async function submit() {
      var rules = root.TycoonLeaderboardScore;
      var name = rules ? rules.validateName(nameInput.value) : { ok: false, error: 'name' };
      if (!name.ok) {
        setStatus(messageFor(name.error), true);
        return;
      }
      var valuation = rules.validateValuation(currentValuation());
      if (!valuation.ok) {
        setStatus(messageFor('valuation'), true);
        return;
      }
      var last = Number(readKey(LAST_KEY));
      if (rules && !rules.rateOpen(last, Date.now())) {
        setStatus(messageFor('rate'), true);
        return;
      }
      writeKey(NAME_KEY, name.name);
      nameInput.value = name.name;
      setStatus('Posting…', false);
      try {
        var res = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: name.name, valuation: valuation.valuation, clientId: clientId() })
        });
        var data = await res.json().catch(function () { return {}; });
        if (res.status === 429) {
          setStatus(messageFor('rate'), true);
          return;
        }
        if (!res.ok) {
          setStatus(messageFor(data && data.error), true);
          return;
        }
        writeKey(LAST_KEY, String(Date.now()));
        if (data.kept) setStatus('Your best on the board is still ' + money(data.valuation, options.fmt) + '.', false);
        else setStatus('Posted ' + money(data.valuation, options.fmt) + ' as ' + data.name + '.', false);
        await refresh(true);
      } catch (err) {
        setStatus(messageFor('network'), true);
      }
    }

    document.getElementById('tycoon-lb-submit').addEventListener('click', submit);
    document.getElementById('tycoon-lb-refresh').addEventListener('click', refresh);
    nameInput.addEventListener('change', function () {
      var checked = root.TycoonLeaderboardScore && root.TycoonLeaderboardScore.validateName(nameInput.value);
      if (checked && checked.ok) writeKey(NAME_KEY, checked.name);
    });

    root.TycoonLeaderboard.open = open;
    root.TycoonLeaderboard.close = close;
  }

  root.TycoonLeaderboard = { attach: attach, clientKey: CLIENT_KEY, nameKey: NAME_KEY };
})(typeof globalThis !== 'undefined' ? globalThis : this);
