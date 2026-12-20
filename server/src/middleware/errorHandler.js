'use strict';

const env = require('../config/env');
const logger = require('../config/logger');
const ApiError = require('../utils/ApiError');

function notFound(req, res, next) {
  next(new ApiError(404, 'NOT_FOUND', 'No such endpoint.'));
}

// Every failure leaves through here, in one shape: { error: { code, message, details?, requestId } }.
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  const requestId = req.id;

  if (err instanceof ApiError) {
    if (err.status >= 500) logger.error({ err, requestId }, err.message);
    return res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
        requestId,
      },
    });
  }

  // A duplicate key from the unique index is a conflict the caller can act on.
  if (err && err.code === 11000) {
    return res.status(409).json({
      error: {
        code: 'DUPLICATE',
        message: 'That record already exists.',
        requestId,
      },
    });
  }

  if (err && err.name === 'ValidationError') {
    const details = Object.keys(err.errors || {}).map((key) => ({
      path: key,
      message: err.errors[key].message,
    }));
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Request validation failed.', details, requestId },
    });
  }

  if (err && err.name === 'CastError') {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Malformed identifier.', requestId },
    });
  }

  logger.error({ err, requestId }, 'unhandled error');
  return res.status(500).json({
    error: {
      code: 'INTERNAL',
      message: 'Something went wrong on the server.',
      requestId,
    },
  });
}

module.exports = { errorHandler, notFound };
