'use strict';

const crypto = require('crypto');

// Every response carries an id, so a report of "something failed" can be matched to a
// log line without guessing.
function requestId(req, res, next) {
  const incoming = req.headers['x-request-id'];
  const id = typeof incoming === 'string' && incoming.length <= 64 ? incoming : crypto.randomUUID();
  req.id = id;
  res.setHeader('X-Request-Id', id);
  next();
}

module.exports = requestId;
