'use strict';

const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/dailyLog.controller');
const { writeBody, listQuery, rangeQuery, dayKey } = require('../validators/dailyLog.validator');

const router = express.Router();

const dayParam = z.object({ dayKey });

router.get('/', validate({ query: listQuery }), asyncHandler(controller.list));
router.get('/calendar', validate({ query: rangeQuery }), asyncHandler(controller.calendar));

router.get('/:dayKey', validate({ params: dayParam }), asyncHandler(controller.get));
router.put(
  '/:dayKey',
  validate({ params: dayParam, body: writeBody }),
  asyncHandler(controller.put)
);
router.patch(
  '/:dayKey',
  validate({ params: dayParam, body: writeBody }),
  asyncHandler(controller.patch)
);
router.delete('/:dayKey', validate({ params: dayParam }), asyncHandler(controller.remove));

module.exports = router;
