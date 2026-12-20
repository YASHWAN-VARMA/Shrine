'use strict';

const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/habit.controller');
const {
  createHabitBody,
  updateHabitBody,
  entryBody,
  rangeQuery,
  statsQuery,
  dayKey,
} = require('../validators/habit.validator');

const router = express.Router();

const idParam = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i, 'Not a valid id.') });
const entryParams = idParam.extend({ dayKey });

router.get('/', asyncHandler(controller.list));
router.post('/', validate({ body: createHabitBody }), asyncHandler(controller.create));

// Stats and range reads sit before /:id so a path segment like "stats" is never read as
// an identifier.
router.get('/stats', validate({ query: statsQuery }), asyncHandler(controller.stats));
router.get('/entries', validate({ query: rangeQuery }), asyncHandler(controller.entries));

router.get('/:id', validate({ params: idParam }), asyncHandler(controller.get));
router.patch('/:id', validate({ params: idParam, body: updateHabitBody }), asyncHandler(controller.update));
router.post('/:id/archive', validate({ params: idParam }), asyncHandler(controller.archive));
router.post('/:id/unarchive', validate({ params: idParam }), asyncHandler(controller.unarchive));
router.delete('/:id', validate({ params: idParam }), asyncHandler(controller.remove));
router.get('/:id/streak', validate({ params: idParam }), asyncHandler(controller.streak));

router.put(
  '/:id/entries/:dayKey',
  validate({ params: entryParams, body: entryBody }),
  asyncHandler(controller.setEntry)
);
router.delete(
  '/:id/entries/:dayKey',
  validate({ params: entryParams }),
  asyncHandler(controller.removeEntry)
);

module.exports = router;
