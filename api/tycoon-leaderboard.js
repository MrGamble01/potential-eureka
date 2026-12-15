/* GET/POST /api/tycoon-leaderboard
   Shared end-of-run valuations for Startup Tycoon.
   Rows live in the private Blob store already connected to this project
   (BLOB_READ_WRITE_TOKEN). No token, no board — the route says so. */
'use strict';

const { createBlobIo, handleRequest } = require('../tycoon/leaderboard-store');

module.exports = function handler(req, res) {
  return handleRequest(req, res, createBlobIo(process.env));
};
