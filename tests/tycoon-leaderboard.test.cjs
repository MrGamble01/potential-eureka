const assert = require('node:assert/strict');
const test = require('node:test');
const score = require('../tycoon/leaderboard-score');
const store = require('../tycoon/leaderboard-store');

const ID = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

function resCapture() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(k, v) { this.headers[k] = v; },
    end(payload) { this.body = payload || ''; }
  };
}

test('valuation submissions reject junk and keep a real run', () => {
  assert.equal(score.validateValuation(0).ok, false);
  assert.equal(score.validateValuation(-5).ok, false);
  assert.equal(score.validateValuation(1.5).ok, false);
  assert.equal(score.validateValuation(NaN).ok, false);
  assert.equal(score.validateValuation(Infinity).ok, false);
  assert.equal(score.validateValuation(score.VALUATION_MAX + 1).ok, false);
  assert.equal(score.validateValuation('nope').ok, false);
  assert.equal(score.validateValuation(1250000).valuation, 1250000);
  assert.equal(score.validateValuation(score.VALUATION_MAX).ok, true);
  assert.equal(score.validateSubmission({ name: 'Ada', valuation: 400, clientId: ID }).ok, true);
  assert.equal(score.validateSubmission({ name: 'Ada', valuation: -1, clientId: ID }).error, 'valuation');
  assert.equal(score.validateSubmission({ name: '', valuation: 10, clientId: ID }).error, 'name');
  assert.equal(score.validateSubmission({ name: 'this name is way too long', valuation: 10, clientId: ID }).error, 'name');
  assert.equal(score.validateSubmission({ name: 'Ada', valuation: 10, clientId: 'nope' }).error, 'client');
});

test('names stay short and a light profanity filter rejects the obvious ones', () => {
  assert.equal(score.validateName('  Ada Lovelace ').name, 'Ada Lovelace');
  assert.equal(score.validateName('Ada Lovelace').ok, true);
  assert.equal(score.cleanName('  Mira   Chen '), 'Mira Chen');
  assert.equal(score.validateName('José').name, 'José');
  assert.equal(score.validateName('shit').error, 'profanity');
  assert.equal(score.validateName('oh shit').error, 'profanity');
  assert.equal(score.validateName('fuuuck').error, 'profanity');
  assert.equal(score.validateName('f***').error, 'name');
  assert.equal(score.profane('class'), false);
  assert.equal(score.profane('Dickens'), false);
  assert.equal(score.validateName('<script>').error, 'name');
});

test('a client can post once per window, and a lower score does not replace the best', async () => {
  const io = store.memoryIo();
  const t0 = 1_700_000_000_000;
  const first = await store.submitScore(io, { name: 'Ada', valuation: 5000, clientId: ID }, t0);
  assert.equal(first.status, 200);
  assert.equal(first.body.kept, false);
  const rushed = await store.submitScore(io, { name: 'Ada', valuation: 9000, clientId: ID }, t0 + 1000);
  assert.equal(rushed.status, 429);
  assert.equal(score.rateOpen(t0, t0 + score.RATE_MS, score.RATE_MS), true);
  const lower = await store.submitScore(io, { name: 'Ada', valuation: 100, clientId: ID }, t0 + score.RATE_MS);
  assert.equal(lower.body.kept, true);
  assert.equal(lower.body.valuation, 5000);
  const higher = await store.submitScore(io, { name: 'Ada L', valuation: 80000, clientId: ID }, t0 + score.RATE_MS * 2);
  assert.equal(higher.body.kept, false);
  const board = await store.readBoard(io, ID);
  assert.equal(board.rows.length, 1);
  assert.equal(board.rows[0].valuation, 80000);
  assert.equal(board.rows[0].you, true);
  assert.equal(board.rows[0].name, 'Ada L');
});

test('the top 20 stay ranked and a later row is still marked as yours', () => {
  const entries = [];
  for (let i = 0; i < 25; i++) {
    entries.push({
      clientId: 'aaaaaaaa-aaaa-4aaa-8aaa-' + String(i).padStart(12, '0'),
      name: 'P' + i,
      valuation: 1000 + i,
      at: 1000 + i
    });
  }
  entries.push({ clientId: OTHER, name: 'You', valuation: 10, at: 50 });
  const board = score.rankBoard(entries, OTHER);
  assert.equal(board.rows.length, 21);
  assert.equal(board.rows[0].rank, 1);
  assert.equal(board.rows[0].valuation, 1024);
  assert.equal(board.you.rank, 26);
  assert.equal(board.you.inTop, false);
  assert.equal(board.rows[20].you, true);
  assert.equal(board.rows[20].name, 'You');
});

test('a dry run and a test client never write a row', async () => {
  const io = store.memoryIo();
  let puts = 0;
  const wrapped = {
    files: io.files,
    put: async (...args) => { puts += 1; return io.put(...args); },
    list: (prefix) => io.list(prefix),
    del: (urls) => io.del(urls)
  };
  const dry = await store.submitScore(wrapped, {
    name: 'Ada Qz', valuation: 400, clientId: ID, dryRun: true
  }, 1_700_000_000_000);
  assert.equal(dry.status, 200);
  assert.equal(dry.body.dry, true);
  const prefixed = await store.submitScore(wrapped, {
    name: 'Nia Qz',
    valuation: 400,
    clientId: 'test-11111111-1111-4111-8111-111111111111'
  }, 1_700_000_000_000);
  assert.equal(prefixed.status, 200);
  assert.equal(prefixed.body.dry, true);
  assert.equal(puts, 0);
  const board = await store.readBoard(io, '');
  assert.equal(board.rows.length, 0);
});

test('the route refuses a bad valuation before it touches the store', async () => {
  store.resetRateBuckets();
  const io = store.memoryIo();
  const res = resCapture();
  await store.handleRequest({
    method: 'POST',
    headers: {},
    body: { name: 'Ada', valuation: -20, clientId: ID }
  }, res, io);
  assert.equal(res.statusCode, 400);
  assert.equal(JSON.parse(res.body).error, 'valuation');
  assert.equal(io.files.size, 0);
});

test('a missing blob token is reported instead of a fake board', async () => {
  const res = resCapture();
  await store.handleRequest({ method: 'GET', headers: {}, url: '/api/tycoon-leaderboard' }, res, null);
  assert.equal(res.statusCode, 503);
  assert.equal(JSON.parse(res.body).error, 'unconfigured');
  assert.equal(store.createBlobIo({}), null);
  assert.equal(typeof store.createBlobIo({ BLOB_READ_WRITE_TOKEN: 'token' }).put, 'function');
});
