'use strict';

// Wraps an async handler so a rejected promise reaches the error middleware instead of
// hanging the request. Express 4 does not do this on its own.
function asyncHandler(handler) {
  return function wrapped(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

module.exports = asyncHandler;
