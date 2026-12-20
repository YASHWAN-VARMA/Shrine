'use strict';

const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/achievement.controller');
const {
  id,
  achievementBody,
  achievementPatch,
  visibilityBody,
  suggestionBody,
  listQuery,
} = require('../validators/achievement.validator');

const router = express.Router();
const idParam = z.object({ id });

router.get('/', validate({ query: listQuery }), asyncHandler(controller.list));
router.post('/', validate({ body: achievementBody }), asyncHandler(controller.create));

// Computed, not stored: these sit before /:id so they are never read as identifiers.
router.get('/suggestions', asyncHandler(controller.suggestions));
router.post(
  '/from-suggestion',
  validate({ body: suggestionBody }),
  asyncHandler(controller.createFromSuggestion)
);

router.get('/:id', validate({ params: idParam }), asyncHandler(controller.get));
router.patch('/:id', validate({ params: idParam, body: achievementPatch }), asyncHandler(controller.update));
router.post(
  '/:id/visibility',
  validate({ params: idParam, body: visibilityBody }),
  asyncHandler(controller.setVisibility)
);
router.delete('/:id', validate({ params: idParam }), asyncHandler(controller.remove));

module.exports = router;
