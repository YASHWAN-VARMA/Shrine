'use strict';

const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const requireAuth = require('../middleware/requireAuth');
const { loginLimiter } = require('../middleware/rateLimit');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/auth.controller');
const {
  registerBody,
  loginBody,
  updateMeBody,
  changePasswordBody,
} = require('../validators/auth.validator');

const router = express.Router();

// Public: the first-run account, sign-in, and the refresh that a page reload needs.
router.get('/registration-status', asyncHandler(controller.registrationStatus));
router.post('/register', validate({ body: registerBody }), asyncHandler(controller.register));
router.post('/login', loginLimiter, validate({ body: loginBody }), asyncHandler(controller.login));
router.post('/refresh', asyncHandler(controller.refresh));

// Everything below needs a valid access token. requireAuth is applied here rather than
// per route, so a route added later is protected without anyone remembering.
router.use(requireAuth);

router.post('/logout', asyncHandler(controller.logout));
router.post('/logout-all', asyncHandler(controller.logoutAll));
router.get('/me', asyncHandler(controller.me));
router.patch('/me', validate({ body: updateMeBody }), asyncHandler(controller.updateMe));
router.post('/password', validate({ body: changePasswordBody }), asyncHandler(controller.changePassword));
router.get('/sessions', asyncHandler(controller.listSessions));
router.delete(
  '/sessions/:id',
  validate({ params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i, 'Not a valid id.') }) }),
  asyncHandler(controller.revokeSession)
);

module.exports = router;
