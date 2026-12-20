'use strict';

const ApiError = require('../utils/ApiError');

// One validator for body, query and params. Unknown keys are rejected where the shape
// is strict, so a typo fails loudly instead of being ignored.
function validate(schemas = {}) {
  return function validateRequest(req, res, next) {
    try {
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query);
      }
      if (schemas.params) {
        req.params = schemas.params.parse(req.params);
      }
      return next();
    } catch (error) {
      if (error && error.issues) {
        const details = error.issues.map((issue) => ({
          path: issue.path.join('.') || '(root)',
          message: issue.message,
        }));
        return next(ApiError.badRequest('VALIDATION_ERROR', 'Request validation failed.', details));
      }
      return next(error);
    }
  };
}

module.exports = validate;
