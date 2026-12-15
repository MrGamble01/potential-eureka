/* Startup Tycoon office leaderboard — validation only.
   Shared by the browser and the Vercel route. No storage, no DOM. */
(function (root) {
  var NAME_MAX = 16;
  var VALUATION_MIN = 1;
  var VALUATION_MAX = 1e15;
  var CLIENT_RE = /^[a-z0-9-]{8,64}$/;
  var RATE_MS = 20000;
  var TOP = 20;

  // Whole tokens, plus a few strings that should not hide inside a name.
  var TOKEN_BAN = {
    ass: 1, bitch: 1, bastard: 1, crap: 1, cock: 1, damn: 1, dick: 1,
    fuck: 1, fucking: 1, piss: 1, porn: 1, shit: 1, slut: 1, tits: 1,
    nazi: 1, rape: 1, retard: 1
  };
  var STEM_BAN = ['fuck', 'shit', 'bitch', 'nigger', 'faggot', 'retard', 'cunt'];

  function cleanName(raw) {
    if (typeof raw !== 'string') return '';
    var name = raw.replace(/\s+/g, ' ').trim();
    if (name.length < 1 || name.length > NAME_MAX) return '';
    if (!/^[\p{L}\p{N}][\p{L}\p{N} '’-]{0,15}$/u.test(name)) return '';
    return name;
  }

  function lettersOnly(name) {
    return String(name || '')
      .toLowerCase()
      .replace(/0/g, 'o')
      .replace(/1/g, 'i')
      .replace(/3/g, 'e')
      .replace(/4/g, 'a')
      .replace(/5/g, 's')
      .replace(/7/g, 't')
      .replace(/[@$]/g, 'a')
      .replace(/[^a-z]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/([^ ])\1{2,}/g, '$1');
  }

  function profane(name) {
    var spaced = lettersOnly(name);
    if (!spaced) return false;
    var tokens = spaced.split(' ');
    for (var i = 0; i < tokens.length; i++) {
      if (TOKEN_BAN[tokens[i]]) return true;
    }
    var compact = tokens.join('');
    for (var j = 0; j < STEM_BAN.length; j++) {
      if (compact.indexOf(STEM_BAN[j]) !== -1) return true;
    }
    return false;
  }

  function validateName(raw) {
    var name = cleanName(raw);
    if (!name) return { ok: false, error: 'name' };
    if (profane(name)) return { ok: false, error: 'profanity' };
    return { ok: true, name: name };
  }

  function validateValuation(raw) {
    var n = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
    if (typeof n !== 'number' || !Number.isFinite(n) || !Number.isSafeInteger(n)) {
      return { ok: false, error: 'valuation' };
    }
    if (n < VALUATION_MIN || n > VALUATION_MAX) return { ok: false, error: 'valuation' };
    return { ok: true, valuation: n };
  }

  function validateClientId(raw) {
    var id = String(raw || '').trim().toLowerCase();
    if (!CLIENT_RE.test(id)) return { ok: false, error: 'client' };
    return { ok: true, id: id };
  }

  function validateSubmission(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return { ok: false, error: 'bad_request' };
    }
    var name = validateName(body.name);
    if (!name.ok) return name;
    var valuation = validateValuation(body.valuation);
    if (!valuation.ok) return valuation;
    var client = validateClientId(body.clientId || body.client_id || body.id);
    if (!client.ok) return client;
    return { ok: true, name: name.name, valuation: valuation.valuation, clientId: client.id };
  }

  function rateOpen(lastAt, now, windowMs) {
    var window = windowMs || RATE_MS;
    var at = Number(lastAt);
    var clock = Number(now);
    if (!Number.isFinite(at) || at <= 0) return true;
    if (!Number.isFinite(clock)) return false;
    return clock - at >= window;
  }

  function bestByClient(entries) {
    var map = new Map();
    (entries || []).forEach(function (row) {
      if (!row || !row.clientId) return;
      var prev = map.get(row.clientId);
      if (!prev || row.valuation > prev.valuation || (row.valuation === prev.valuation && row.at < prev.at)) {
        map.set(row.clientId, row);
      }
    });
    return Array.from(map.values());
  }

  function rankBoard(entries, me, limit) {
    var topN = limit || TOP;
    var rows = bestByClient(entries).sort(function (a, b) {
      if (b.valuation !== a.valuation) return b.valuation - a.valuation;
      if (a.at !== b.at) return a.at - b.at;
      return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
    });
    var mine = null;
    var ranked = rows.map(function (row, i) {
      var you = !!me && row.clientId === me;
      var out = {
        rank: i + 1,
        name: row.name,
        valuation: row.valuation,
        clientId: row.clientId,
        at: row.at,
        you: you
      };
      if (you) mine = out;
      return out;
    });
    var visible = ranked.slice(0, topN).map(function (row) {
      return {
        rank: row.rank,
        name: row.name,
        valuation: row.valuation,
        you: row.you
      };
    });
    var youRow = null;
    if (mine) {
      youRow = { rank: mine.rank, name: mine.name, valuation: mine.valuation, inTop: mine.rank <= topN };
      if (!youRow.inTop) {
        visible.push({ rank: mine.rank, name: mine.name, valuation: mine.valuation, you: true });
      }
    }
    return { rows: visible, you: youRow };
  }

  var api = {
    NAME_MAX: NAME_MAX,
    VALUATION_MIN: VALUATION_MIN,
    VALUATION_MAX: VALUATION_MAX,
    RATE_MS: RATE_MS,
    TOP: TOP,
    cleanName: cleanName,
    profane: profane,
    validateName: validateName,
    validateValuation: validateValuation,
    validateClientId: validateClientId,
    validateSubmission: validateSubmission,
    rateOpen: rateOpen,
    bestByClient: bestByClient,
    rankBoard: rankBoard
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TycoonLeaderboardScore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
