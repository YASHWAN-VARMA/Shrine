'use strict';

const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/goal.controller');
const { id, goalBody, goalPatch, progressBody, listQuery } = require('../validators/goal.validator');

const router = express.Router();
const idParam = z.object({ id });

router.get('/', validate({ query: listQuery }), asyncHandler(controller.list));
router.post('/', validate({ body: goalBody }), asyncHandler(controller.create));
router.get('/:id', validate({ params: idParam }), asyncHandler(controller.get));
router.patch('/:id', validate({ params: idParam, body: goalPatch }), asyncHandler(controller.update));
router.post(
  '/:id/progress',
  validate({ params: idParam, body: progressBody }),
  asyncHandler(controller.addProgress)
);
router.delete('/:id', validate({ params: idParam }), asyncHandler(controller.remove));

module.exports = router;
