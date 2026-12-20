'use strict';

const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/project.controller');
const { id, projectBody, projectPatch, projectQuery } = require('../validators/project.validator');

const router = express.Router();
const idParam = z.object({ id });

router.get('/', validate({ query: projectQuery }), asyncHandler(controller.list));
router.post('/', validate({ body: projectBody }), asyncHandler(controller.create));
router.get('/:id', validate({ params: idParam }), asyncHandler(controller.get));
router.patch('/:id', validate({ params: idParam, body: projectPatch }), asyncHandler(controller.update));
router.delete('/:id', validate({ params: idParam }), asyncHandler(controller.remove));

module.exports = router;
