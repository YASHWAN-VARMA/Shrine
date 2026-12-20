'use strict';

const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/cp.controller');
const {
  id,
  problemBody,
  problemPatch,
  contestBody,
  contestPatch,
  problemQuery,
  contestQuery,
  statsQuery,
} = require('../validators/cp.validator');

const router = express.Router();

const idParam = z.object({ id });

router.get('/problems', validate({ query: problemQuery }), asyncHandler(controller.listProblems));
router.post('/problems', validate({ body: problemBody }), asyncHandler(controller.createProblem));
router.get('/problems/:id', validate({ params: idParam }), asyncHandler(controller.getProblem));
router.patch(
  '/problems/:id',
  validate({ params: idParam, body: problemPatch }),
  asyncHandler(controller.updateProblem)
);
router.delete('/problems/:id', validate({ params: idParam }), asyncHandler(controller.deleteProblem));

router.get('/contests', validate({ query: contestQuery }), asyncHandler(controller.listContests));
router.post('/contests', validate({ body: contestBody }), asyncHandler(controller.createContest));
router.get('/contests/:id', validate({ params: idParam }), asyncHandler(controller.getContest));
router.patch(
  '/contests/:id',
  validate({ params: idParam, body: contestPatch }),
  asyncHandler(controller.updateContest)
);
router.delete('/contests/:id', validate({ params: idParam }), asyncHandler(controller.deleteContest));

router.get('/stats', validate({ query: statsQuery }), asyncHandler(controller.stats));

module.exports = router;
