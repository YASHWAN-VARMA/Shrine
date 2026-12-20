'use strict';

const env = require('../config/env');
const ApiError = require('../utils/ApiError');

// The public surface is off unless the instance turns it on. While it is off every path
// answers 404, so a disabled public API is indistinguishable from one that was never
// built. The check is a function of the environment so the decision is testable.
function isPublicApiEnabled(config) {
  return Boolean(config.PUBLIC_API_ENABLED);
}

function publicApiGate(req, res, next) {
  if (!isPublicApiEnabled(env)) return next(ApiError.notFound());

  // Read-only by construction: the method is checked before any handler is reached, so
  // a route added later cannot accidentally accept a write.
  if (req.method !== 'GET') {
    res.set('Allow', 'GET');
    return next(new ApiError(405, 'METHOD_NOT_ALLOWED', 'The public API is read-only.'));
  }

  // A public read carries no cookies and no credentials, so any origin the instance
  // names may read it. An origin it does not name gets no CORS header, which means the
  // browser blocks the read rather than the server refusing to answer.
  // The public surface is read by anyone, without credentials, so the private app's
  // credentialed CORS headers are removed before this router answers.
  res.removeHeader('Access-Control-Allow-Credentials');

  const origin = req.get('origin');
  if (origin && env.publicApiOrigins.includes(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.vary('Origin');
  } else {
    // The app-wide CORS middleware answers for the private client. On the public surface
    // that header would name an origin the reader is not, so it is removed rather than
    // left to say something misleading.
    res.removeHeader('Access-Control-Allow-Origin');
  }

  // Published records change slowly and are the same for every reader.
  res.set('Cache-Control', 'public, max-age=300');
  next();
}

module.exports = { publicApiGate, isPublicApiEnabled };
