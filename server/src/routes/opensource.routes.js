'use strict';

const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/opensource.controller');
const {
  id,
  programmeBody,
  programmePatch,
  organisationBody,
  organisationPatch,
  contributionBody,
  contributionPatch,
  contributionQuery,
  organisationQuery,
  statsQuery,
} = require('../validators/opensource.validator');

const router = express.Router();

const idParam = z.object({ id });

router.get('/programmes', asyncHandler(controller.listProgrammes));
router.post('/programmes', validate({ body: programmeBody }), asyncHandler(controller.createProgramme));
router.get('/programmes/:id', validate({ params: idParam }), asyncHandler(controller.getProgramme));
router.patch(
  '/programmes/:id',
  validate({ params: idParam, body: programmePatch }),
  asyncHandler(controller.updateProgramme)
);
router.delete('/programmes/:id', validate({ params: idParam }), asyncHandler(controller.deleteProgramme));

router.get('/organisations', validate({ query: organisationQuery }), asyncHandler(controller.listOrganisations));
router.post(
  '/organisations',
  validate({ body: organisationBody }),
  asyncHandler(controller.createOrganisation)
);
router.get('/organisations/:id', validate({ params: idParam }), asyncHandler(controller.getOrganisation));
router.patch(
  '/organisations/:id',
  validate({ params: idParam, body: organisationPatch }),
  asyncHandler(controller.updateOrganisation)
);
router.delete(
  '/organisations/:id',
  validate({ params: idParam }),
  asyncHandler(controller.deleteOrganisation)
);

router.get('/contributions', validate({ query: contributionQuery }), asyncHandler(controller.listContributions));
router.post(
  '/contributions',
  validate({ body: contributionBody }),
  asyncHandler(controller.createContribution)
);
router.get('/contributions/:id', validate({ params: idParam }), asyncHandler(controller.getContribution));
router.patch(
  '/contributions/:id',
  validate({ params: idParam, body: contributionPatch }),
  asyncHandler(controller.updateContribution)
);
router.delete(
  '/contributions/:id',
  validate({ params: idParam }),
  asyncHandler(controller.deleteContribution)
);

router.get('/stats', validate({ query: statsQuery }), asyncHandler(controller.stats));

module.exports = router;
