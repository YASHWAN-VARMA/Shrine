'use strict';

const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/platform.controller');
const {
  id,
  createPlatformBody,
  updatePlatformBody,
  updateActivityTypeBody,
  createActivityBody,
  updateActivityBody,
  listQuery,
  listPlatformsQuery,
  activityType,
} = require('../validators/platform.validator');

const router = express.Router();

const idParam = z.object({ id });
const typeParam = z.object({ id, key: z.string().trim().min(1).max(40) });
const activityParam = z.object({ activityId: id });

router.get('/', validate({ query: listPlatformsQuery }), asyncHandler(controller.list));
router.post('/', validate({ body: createPlatformBody }), asyncHandler(controller.create));

// Cross-platform activity reads sit before /:id so "activities" is never read as an id.
router.get('/activities', validate({ query: listQuery }), asyncHandler(controller.listActivities));
router.get('/activities/:activityId', validate({ params: activityParam }), asyncHandler(controller.getActivity));
router.patch(
  '/activities/:activityId',
  validate({ params: activityParam, body: updateActivityBody }),
  asyncHandler(controller.updateActivity)
);
router.delete(
  '/activities/:activityId',
  validate({ params: activityParam }),
  asyncHandler(controller.removeActivity)
);

router.get('/:id', validate({ params: idParam }), asyncHandler(controller.get));
router.patch('/:id', validate({ params: idParam, body: updatePlatformBody }), asyncHandler(controller.update));
router.post('/:id/archive', validate({ params: idParam }), asyncHandler(controller.archive));
router.post('/:id/unarchive', validate({ params: idParam }), asyncHandler(controller.unarchive));
router.delete('/:id', validate({ params: idParam }), asyncHandler(controller.remove));

router.post(
  '/:id/activity-types',
  validate({ params: idParam, body: activityType }),
  asyncHandler(controller.addType)
);
router.patch(
  '/:id/activity-types/:key',
  validate({ params: typeParam, body: updateActivityTypeBody }),
  asyncHandler(controller.updateType)
);
router.post(
  '/:id/activity-types/:key/retire',
  validate({ params: typeParam }),
  asyncHandler(controller.retireType)
);

router.get('/:id/activities', validate({ params: idParam, query: listQuery }), asyncHandler(controller.listActivities));
router.post(
  '/:id/activities',
  validate({ params: idParam, body: createActivityBody }),
  asyncHandler(controller.createActivity)
);

module.exports = router;
