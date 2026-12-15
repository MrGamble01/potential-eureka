/* Leaderboard rows in the private Vercel Blob store.
   One pathname per submission so a list is enough to rank them.
   The browser never talks to Blob directly. */
'use strict';

const score = require('./leaderboard-score');

const PREFIX = 'tycoon-board/p/';
const BLOB_API = 'https://vercel.com/api/blob';
const PATH_RE = /^tycoon-board\/p\/([a-z0-9-]{8,64})\/(\d{1,16})\/(\d{11,16})-([A-Za-z0-9_-]{1,128})\.json$/;

function encodeName(name) {
  return Buffer.from(name, 'utf8').toString('base64url');
}

function decodeName(encoded) {
  try {
    var text = Buffer.from(String(encoded || ''), 'base64url').toString('utf8');
    var checked = score.validateName(text);
    return checked.ok ? checked.name : '';
  } catch (err) {
    return '';
  }
}

function entryPath(clientId, valuation, at, name) {
  return PREFIX + clientId + '/' + valuation + '/' + at + '-' + encodeName(name) + '.json';
}

function parseEntryPath(pathname) {
  var match = PATH_RE.exec(String(pathname || '').replace(/^\//, ''));
  if (!match) return null;
  var valuation = Number(match[2]);
  var at = Number(match[3]);
  var name = decodeName(match[4]);
  var client = score.validateClientId(match[1]);
  var value = score.validateValuation(valuation);
  if (!client.ok || !value.ok || !name || !Number.isFinite(at) || at <= 0) return null;
  return { clientId: client.id, valuation: value.valuation, at: at, name: name, pathname: match[0] };
}

function memoryIo() {
  var files = new Map();
  return {
    files: files,
    async put(pathname, body) {
      var url = 'mem:' + pathname;
      files.set(pathname, { pathname: pathname, url: url, body: body });
      return { pathname: pathname, url: url };
    },
    async list(prefix) {
      var blobs = [];
      for (var pair of files) {
        if (pair[0].indexOf(prefix) === 0) blobs.push({ pathname: pair[0], url: pair[1].url });
      }
      return { blobs: blobs, truncated: false };
    },
    async del(urls) {
      urls.forEach(function (url) { files.delete(String(url).replace(/^mem:/, '')); });
    }
  };
}

async function listPrefix(io, prefix) {
  var listed = await io.list(prefix);
  var blobs = listed && listed.blobs ? listed.blobs : (Array.isArray(listed) ? listed : []);
  return { blobs: blobs, truncated: !!(listed && listed.truncated) };
}

async function readEntries(io) {
  var listed = await listPrefix(io, PREFIX);
  var entries = [];
  listed.blobs.forEach(function (blob) {
    var row = parseEntryPath(blob.pathname || blob);
    if (row) entries.push(row);
  });
  return { entries: entries, truncated: listed.truncated };
}

async function clientBlobs(io, clientId) {
  var listed = await listPrefix(io, PREFIX + clientId + '/');
  return listed.blobs.map(function (blob) {
    return {
      pathname: String(blob.pathname || '').replace(/^\//, ''),
      url: blob.url || blob.pathname,
      row: parseEntryPath(blob.pathname || blob)
    };
  }).filter(function (blob) { return blob.row; });
}

function isDryRun(body, parsed) {
  if (body && (body.dryRun === true || body.dry === true)) return true;
  var id = parsed && parsed.clientId ? parsed.clientId : '';
  return id.indexOf('test-') === 0;
}

async function submitScore(io, body, now) {
  var parsed = score.validateSubmission(body);
  if (!parsed.ok) return { status: 400, body: { error: parsed.error } };
  if (isDryRun(body, parsed)) {
    return {
      status: 200,
      body: { ok: true, dry: true, valuation: parsed.valuation, name: parsed.name }
    };
  }
  var clock = Number.isFinite(now) ? now : Date.now();
  var existing = await clientBlobs(io, parsed.clientId);
  var lastAt = 0;
  var best = null;
  existing.forEach(function (blob) {
    if (blob.row.at > lastAt) lastAt = blob.row.at;
    if (!best || blob.row.valuation > best.valuation) best = blob.row;
  });
  if (!score.rateOpen(lastAt, clock)) {
    return { status: 429, body: { error: 'rate', retryMs: score.RATE_MS - (clock - lastAt) } };
  }
  if (best && parsed.valuation < best.valuation) {
    return {
      status: 200,
      body: { ok: true, kept: true, valuation: best.valuation, name: best.name }
    };
  }
  var pathname = entryPath(parsed.clientId, parsed.valuation, clock, parsed.name);
  await io.put(pathname, JSON.stringify({
    name: parsed.name,
    valuation: parsed.valuation,
    clientId: parsed.clientId,
    at: clock
  }));
  var stale = existing.filter(function (blob) { return blob.pathname !== pathname; });
  if (stale.length) await io.del(stale.map(function (blob) { return blob.url; }));
  return {
    status: 200,
    body: { ok: true, kept: false, valuation: parsed.valuation, name: parsed.name }
  };
}

async function readBoard(io, me) {
  var client = me ? score.validateClientId(me) : { ok: false };
  var loaded = await readEntries(io);
  var ranked = score.rankBoard(loaded.entries, client.ok ? client.id : '');
  return {
    rows: ranked.rows,
    you: ranked.you,
    truncated: loaded.truncated
  };
}

function sendJson(res, status, obj) {
  var body = JSON.stringify(obj);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.end(body);
}

function sendEmpty(res, status) {
  res.statusCode = status;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.end();
}

function clientIp(req) {
  var headers = req.headers || {};
  var fwd = headers['x-forwarded-for'] || headers['X-Forwarded-For'];
  var raw = Array.isArray(fwd) ? fwd[0] : fwd;
  if (raw) return String(raw).split(',')[0].trim() || 'unknown';
  return (req.socket && req.socket.remoteAddress) || 'local';
}

var buckets = new Map();

function resetRateBuckets() {
  buckets.clear();
}

function ipLimited(ip) {
  var now = Date.now();
  var key = 'ip:' + ip;
  var bucket = buckets.get(key);
  if (!bucket || now >= bucket.reset) {
    bucket = { count: 0, reset: now + 10 * 60 * 1000 };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  if (buckets.size > 4000) {
    for (var pair of buckets) {
      if (now >= pair[1].reset) buckets.delete(pair[0]);
    }
  }
  return bucket.count > 120;
}

function queryMe(req) {
  if (req.query && req.query.me) return String(req.query.me);
  var raw = req.url || '';
  var q = raw.indexOf('?');
  var params = new URLSearchParams(q >= 0 ? raw.slice(q + 1) : '');
  return params.get('me') || '';
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    if (!req.body.trim()) return {};
    return JSON.parse(req.body);
  }
  if (typeof req[Symbol.asyncIterator] !== 'function') return {};
  var chunks = [];
  var size = 0;
  for await (var chunk of req) {
    var buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > 2048) {
      var err = new Error('too_large');
      err.status = 400;
      throw err;
    }
    chunks.push(buf);
  }
  var text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  return JSON.parse(text);
}

function blobHeaders(token, storeId) {
  var headers = {
    authorization: 'Bearer ' + token,
    'x-api-version': '13'
  };
  if (storeId) headers['x-vercel-blob-store-id'] = storeId;
  return headers;
}

function createBlobIo(env) {
  var token = env && (env.BLOB_READ_WRITE_TOKEN || '');
  if (!token) return null;
  var storeId = (env && env.BLOB_STORE_ID) || 'store_0nUalT0NIWQC7skt';
  return {
    async put(pathname, body) {
      var params = new URLSearchParams({ pathname: pathname });
      var res = await fetch(BLOB_API + '/?' + params.toString(), {
        method: 'PUT',
        headers: Object.assign(blobHeaders(token, storeId), {
          'x-vercel-blob-access': 'private',
          'x-content-type': 'application/json',
          'x-add-random-suffix': '0',
          'x-allow-overwrite': '1'
        }),
        body: body
      });
      var text = await res.text();
      if (!res.ok) {
        var err = new Error('blob_put_' + res.status);
        err.detail = text.slice(0, 180);
        throw err;
      }
      try { return JSON.parse(text); } catch (e) { return { pathname: pathname }; }
    },
    async list(prefix) {
      var blobs = [];
      var cursor = '';
      var truncated = false;
      for (var page = 0; page < 8; page++) {
        var params = new URLSearchParams({ prefix: prefix, limit: '1000' });
        if (cursor) params.set('cursor', cursor);
        var res = await fetch(BLOB_API + '?' + params.toString(), { headers: blobHeaders(token, storeId) });
        var text = await res.text();
        if (!res.ok) {
          var err = new Error('blob_list_' + res.status);
          err.detail = text.slice(0, 180);
          throw err;
        }
        var data = JSON.parse(text);
        (data.blobs || []).forEach(function (blob) { blobs.push(blob); });
        if (!data.hasMore || !data.cursor) return { blobs: blobs, truncated: truncated };
        cursor = data.cursor;
      }
      return { blobs: blobs, truncated: true };
    },
    async del(urls) {
      if (!urls.length) return;
      var res = await fetch(BLOB_API + '/delete', {
        method: 'POST',
        headers: Object.assign(blobHeaders(token, storeId), { 'content-type': 'application/json' }),
        body: JSON.stringify({ urls: urls })
      });
      if (!res.ok) {
        try { await res.text(); } catch (e) { /* a leftover lower score still loses the sort */ }
      }
    }
  };
}

async function handleRequest(req, res, io) {
  try {
    var method = req.method || 'GET';
    if (method === 'OPTIONS') return sendEmpty(res, 204);
    if (method === 'GET') {
      if (!io) return sendJson(res, 503, { error: 'unconfigured' });
      var board = await readBoard(io, queryMe(req));
      return sendJson(res, 200, board);
    }
    if (method !== 'POST') {
      res.setHeader('Allow', 'GET, POST, OPTIONS');
      return sendJson(res, 405, { error: 'method' });
    }
    if (ipLimited(clientIp(req))) return sendJson(res, 429, { error: 'rate' });
    var body;
    try { body = await readJsonBody(req); }
    catch (err) { return sendJson(res, err.status || 400, { error: 'bad_request' }); }
    if (!io) return sendJson(res, 503, { error: 'unconfigured' });
    var result = await submitScore(io, body, Date.now());
    return sendJson(res, result.status, result.body);
  } catch (err) {
    console.error('tycoon_board', err && err.message ? err.message : 'error');
    if (!res.headersSent && !res.writableEnded) return sendJson(res, 502, { error: 'store' });
  }
}

module.exports = {
  PREFIX: PREFIX,
  encodeName: encodeName,
  decodeName: decodeName,
  entryPath: entryPath,
  parseEntryPath: parseEntryPath,
  memoryIo: memoryIo,
  submitScore: submitScore,
  readBoard: readBoard,
  createBlobIo: createBlobIo,
  handleRequest: handleRequest,
  resetRateBuckets: resetRateBuckets
};
