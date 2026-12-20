'use strict';

const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/skill.controller');
const {
  id,
  createSkillBody,
  updateSkillBody,
  statusBody,
  milestoneBody,
  milestonePatch,
  listQuery,
} = require('../validators/skill.validator');

const router = express.Router();

const idParam = z.object({ id });
const milestoneParam = z.object({ id, milestoneId: id });

router.get('/', validate({ query: listQuery }), asyncHandler(controller.list));
router.post('/', validate({ body: createSkillBody }), asyncHandler(controller.create));

router.get('/:id', validate({ params: idParam }), asyncHandler(controller.get));
router.patch('/:id', validate({ params: idParam, body: updateSkillBody }), asyncHandler(controller.update));
router.delete('/:id', validate({ params: idParam }), asyncHandler(controller.remove));

router.post('/:id/status', validate({ params: idParam, body: statusBody }), asyncHandler(controller.changeStatus));
router.get('/:id/timeline', validate({ params: idParam }), asyncHandler(controller.timeline));

router.get('/:id/milestones', validate({ params: idParam }), asyncHandler(controller.listMilestones));
router.post(
  '/:id/milestones',
  validate({ params: idParam, body: milestoneBody }),
  asyncHandler(controller.addMilestone)
);
router.patch(
  '/:id/milestones/:milestoneId',
  validate({ params: milestoneParam, body: milestonePatch }),
  asyncHandler(controller.updateMilestone)
);
router.delete(
  '/:id/milestones/:milestoneId',
  validate({ params: milestoneParam }),
  asyncHandler(controller.removeMilestone)
);

module.exports = router;
