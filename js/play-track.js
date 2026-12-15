/* Per-game play tracking.
   Records a session, active time, a device class, and an anonymous
   device id. Hidden-tab time is not counted. Nothing personal is stored
   or sent: no name, email, account, or user agent.

   Buffered visits POST to the shared store. setSend is the plug: it
   receives the buffered records and should return true (or a promise of
   true) once they are accepted. A false or a throw leaves them in the
   buffer for the next flush. The same event id is sent again so a retry
   updates that visit instead of adding another one.

   The store rejects a visit under 500ms with HTTP 400. The browser logs
   that as a console error even when the promise is caught, so a short
   visit is not posted. A finished visit that never reaches 500ms is
   dropped. A network failure or a blocked request resolves false and
   stays in the buffer.

   A visit is posted once it has been visible for 500ms, then again
   about every 45s and when the tab hides, with the same event id.
   The store keeps the longest copy of that id, so a heartbeat updates
   the visit instead of adding another play. pagehide also sends with
   sendBeacon so a closed tab is not the only chance to count.

   Visits are sent only from the production host. Localhost, preview
   deploys, and automated browsers (navigator.webdriver) do not post. */
(function (root) {
  var BUFFER_KEY = 'eureka-play-buffer-v1';
  var DEVICE_KEY = 'eureka-play-device-v1';
  var BUFFER_CAP = 40;
  var SKIP_VIEWS = {
    arcade: 1, dashboard: 1, productivity: 1, orgchart: 1,
    personal: 1, trophy: 1, halloffame: 1
  };

  function memoryStorage() {
    var map = {};
    return {
      getItem: function (key) { return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null; },
      setItem: function (key, value) { map[key] = String(value); }
    };
  }

  function randomId() {
    var cryptoObj = root.crypto;
    if (cryptoObj && cryptoObj.randomUUID) return cryptoObj.randomUUID();
    var bytes = '';
    for (var i = 0; i < 32; i++) bytes += Math.floor(Math.random() * 16).toString(16);
    return bytes.slice(0, 8) + '-' + bytes.slice(8, 12) + '-4' + bytes.slice(13, 16) + '-' + bytes.slice(16, 20) + '-' + bytes.slice(20, 32);
  }

  var FLUSH_MS = 45000;
  var START_MS = 1000;

  // Width alone used to call anything 1440 or wider a desktop, so a
  // maximized laptop never landed in the laptop bucket. A non-touch
  // screen up to 1680px wide is a laptop. A touch screen in the tablet
  // band stays a tablet. Phone stays under 768.
  function deviceClass(width, hints) {
    if (!(width > 0)) return 'unknown';
    hints = hints || {};
    var screenWidth = hints.screenWidth > 0 ? hints.screenWidth : width;
    if (!(screenWidth > 0)) return 'unknown';
    var touch = !!hints.touch;
    if (screenWidth < 768) return 'phone';
    if (touch && screenWidth <= 1366) return 'tablet';
    if (!touch && screenWidth <= 1680) return 'laptop';
    if (screenWidth <= 1024) return 'tablet';
    return 'desktop';
  }

  var PLAY_URL = 'https://lawson-omega.vercel.app/api/play';
  var MIN_DURATION_MS = 500;
  var PROD_HOST = 'potential-eureka-gilt.vercel.app';

  function allowSend() {
    var loc = root.location;
    var host = loc && loc.hostname;
    if (!host) return true;
    if (String(host).toLowerCase() !== PROD_HOST) return false;
    var nav = root.navigator;
    if (nav && nav.webdriver) return false;
    return true;
  }

  function playPayload(record) {
    var started = record && record.startedAt;
    var ms = typeof started === 'number' ? started : Date.parse(started);
    var klass = record && record.deviceClass;
    if (klass !== 'phone' && klass !== 'tablet' && klass !== 'laptop' && klass !== 'desktop') klass = 'unknown';
    var payload = {
      site: 'eureka',
      gameId: record.game,
      startedAt: ms,
      durationMs: record.activeMs,
      deviceClass: klass,
      deviceId: record.deviceId,
      eventId: record.sessionId
    };
    if (record.screenWidth > 0) payload.screenWidth = Math.round(record.screenWidth);
    if (record.screenHeight > 0) payload.screenHeight = Math.round(record.screenHeight);
    return payload;
  }

  function canSend(record) {
    var payload = playPayload(record || {});
    if (!payload.gameId || !payload.eventId || !payload.deviceId) return false;
    if (!(payload.startedAt > 0)) return false;
    if (!(payload.durationMs >= MIN_DURATION_MS)) return false;
    return true;
  }

  function postPlays(rows) {
    if (!allowSend()) return false;
    if (!root.fetch || !rows || !rows.length) return false;
    var ready = [];
    for (var i = 0; i < rows.length; i++) {
      if (canSend(rows[i])) ready.push(rows[i]);
    }
    if (!ready.length) return false;
    var pending;
    try {
      pending = Promise.all(ready.map(function (record) {
        return Promise.resolve().then(function () {
          return root.fetch(PLAY_URL, {
            method: 'POST',
            keepalive: true,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(playPayload(record))
          });
        }).then(function (res) { return !!(res && res.ok); }, function () { return false; });
      }));
    } catch (e) {
      return false;
    }
    return pending.then(function (oks) {
      return oks.length === ready.length && oks.every(Boolean);
    }, function () { return false; });
  }

  // pagehide often cancels a fetch. sendBeacon cannot send
  // application/json across origins (that would preflight), so the
  // body is text/plain. The store parses the JSON either way.
  function beaconPlays(rows) {
    if (!allowSend()) return false;
    var nav = root.navigator;
    if (!nav || typeof nav.sendBeacon !== 'function' || !rows || !rows.length || !root.Blob) return false;
    var queued = false;
    for (var i = 0; i < rows.length; i++) {
      if (!canSend(rows[i])) continue;
      try {
        var blob = new root.Blob([JSON.stringify(playPayload(rows[i]))], { type: 'text/plain' });
        if (nav.sendBeacon(PLAY_URL, blob)) queued = true;
      } catch (e) { /* the keepalive fetch in flush is the other path */ }
    }
    return queued;
  }

  function gameId(path, hash) {
    var p = String(path || '');
    if (/grow-op|drug-lab/.test(p)) return null;
    if (/\/tycoon\/play/.test(p)) return 'tycoon';
    if (/voxel-garden/.test(p)) return 'voxel';
    if (/hearthvale/.test(p)) return 'hearthvale';
    if (/ageofwar/.test(p)) return 'ageofwar';
    if (/ashmarch/.test(p)) return 'ashmarch';
    if (/homeless-village/.test(p)) return 'homeless';
    if (/\/games\/ledger/.test(p)) return 'ledger';
    if (/\/games\/pm-date/.test(p)) return 'pmdate';
    if (p === '/' || /\/index\.html$/.test(p)) {
      var view = String(hash || '').replace(/^#/, '').split('?')[0].split('&')[0].toLowerCase();
      if (!view || SKIP_VIEWS[view]) return null;
      return view;
    }
    return null;
  }

  function createPlayTracker(opts) {
    opts = opts || {};
    var storage = opts.storage || memoryStorage();
    var now = opts.now || function () { return Date.now(); };
    var hidden = opts.hidden || function () { return false; };
    var width = opts.width || function () { return 1280; };
    var site = opts.site || 'eureka';
    var send = opts.send || null;
    var device = readDevice();
    var screen = opts.screen || function () { return {}; };
    var touch = opts.touch || function () { return false; };
    var active = null;

    function classify() {
      var info = screen() || {};
      var w = width();
      var screenWidth = info.width > 0 ? info.width : w;
      return {
        deviceClass: deviceClass(w, { touch: !!touch() || !!info.touch, screenWidth: screenWidth }),
        screenWidth: screenWidth || 0,
        screenHeight: info.height > 0 ? info.height : 0
      };
    }

    function readDevice() {
      var id = storage.getItem(DEVICE_KEY);
      if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
        id = randomId();
        storage.setItem(DEVICE_KEY, id);
      }
      return id;
    }

    function readBuffer() {
      try {
        var parsed = JSON.parse(storage.getItem(BUFFER_KEY) || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) { return []; }
    }

    function writeBuffer(rows) {
      storage.setItem(BUFFER_KEY, JSON.stringify(rows.slice(-BUFFER_CAP)));
    }

    function upsert(record) {
      var rows = readBuffer();
      var i = -1;
      for (var n = 0; n < rows.length; n++) {
        if (rows[n] && rows[n].sessionId === record.sessionId) i = n;
      }
      if (i >= 0) rows[i] = record;
      else rows.push(record);
      writeBuffer(rows);
    }

    function elapsed() {
      if (!active) return 0;
      var extra = active.visibleSince == null ? 0 : Math.max(0, now() - active.visibleSince);
      return active.acc + extra;
    }

    function snapshotRecord() {
      if (!active) return null;
      return {
        site: site,
        game: active.game,
        sessionId: active.sessionId,
        deviceId: device,
        deviceClass: active.deviceClass,
        screenWidth: active.screenWidth,
        screenHeight: active.screenHeight,
        activeMs: elapsed(),
        startedAt: active.startedAt
      };
    }

    function noteVisibility() {
      if (!active) return;
      if (hidden()) {
        if (active.visibleSince != null) {
          active.acc += Math.max(0, now() - active.visibleSince);
          active.visibleSince = null;
        }
      } else if (active.visibleSince == null) {
        active.visibleSince = now();
      }
      var record = snapshotRecord();
      if (record) upsert(record);
    }

    function start(game) {
      if (!game) return stop();
      if (active && active.game === game) return;
      if (active) stop();
      var kind = classify();
      active = {
        game: game,
        sessionId: randomId(),
        deviceClass: kind.deviceClass,
        screenWidth: kind.screenWidth,
        screenHeight: kind.screenHeight,
        startedAt: new Date(now()).toISOString(),
        acc: 0,
        visibleSince: hidden() ? null : now()
      };
      upsert(snapshotRecord());
    }

    function stop() {
      if (!active) return;
      noteVisibility();
      if (!hidden() && active.visibleSince != null) {
        active.acc += Math.max(0, now() - active.visibleSince);
        active.visibleSince = null;
      }
      upsert(snapshotRecord());
      active = null;
      flush();
    }

    function flush() {
      if (!send) return;
      var activeId = active && active.sessionId;
      var rows = readBuffer().filter(function (row) {
        if (!row) return false;
        if (row.activeMs >= MIN_DURATION_MS) return true;
        return row.sessionId === activeId;
      });
      writeBuffer(rows);
      var outbound = [];
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].activeMs >= MIN_DURATION_MS) outbound.push(rows[i]);
      }
      if (!outbound.length) return;
      var result;
      try { result = send(outbound.slice()); }
      catch (e) { return; }
      function accept(ok) {
        if (!ok) return;
        var sent = {};
        for (var n = 0; n < outbound.length; n++) sent[outbound[n].sessionId] = outbound[n].activeMs;
        writeBuffer(readBuffer().filter(function (row) {
          return !(row && sent[row.sessionId] != null && row.activeMs === sent[row.sessionId]);
        }));
      }
      if (result && typeof result.then === 'function') {
        result.then(accept, function () {});
        return;
      }
      accept(!!result);
    }

    function setSend(fn) {
      send = typeof fn === 'function' ? fn : null;
      flush();
    }

    function pulse() {
      if (active) upsert(snapshotRecord());
      flush();
    }

    return {
      start: start,
      stop: stop,
      noteVisibility: noteVisibility,
      setSend: setSend,
      flush: flush,
      pulse: pulse,
      snapshot: readBuffer,
      deviceId: function () { return device; }
    };
  }

  function boot() {
    var tracker = createPlayTracker({
      storage: root.localStorage,
      hidden: function () { return root.document.visibilityState === 'hidden'; },
      width: function () { return root.innerWidth || (root.screen && root.screen.width) || 1280; },
      screen: function () {
        var s = root.screen || {};
        return { width: s.width || 0, height: s.height || 0 };
      },
      touch: function () {
        var nav = root.navigator;
        return !!(nav && nav.maxTouchPoints > 0);
      }
    });

    function sync() {
      var id = gameId(root.location.pathname, root.location.hash);
      if (!id) tracker.stop();
      else tracker.start(id);
    }

    root.addEventListener('hashchange', sync);
    root.document.addEventListener('visibilitychange', function () {
      tracker.noteVisibility();
      if (root.document.visibilityState === 'hidden') tracker.pulse();
    });
    root.addEventListener('pagehide', function () {
      tracker.noteVisibility();
      beaconPlays(tracker.snapshot());
      tracker.stop();
    });
    sync();
    tracker.setSend(postPlays);
    root.setTimeout(function () { tracker.pulse(); }, START_MS);
    root.setInterval(function () { tracker.pulse(); }, FLUSH_MS);
    tracker.gameId = gameId;
    return tracker;
  }

  var api = { createPlayTracker: createPlayTracker, gameId: gameId, deviceClass: deviceClass, playPayload: playPayload, postPlays: postPlays, beaconPlays: beaconPlays, allowSend: allowSend };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && root.document && root.document.head) root.EurekaPlay = boot();
  else if (root) root.EurekaPlay = api;
})(typeof window !== 'undefined' ? window : globalThis);
