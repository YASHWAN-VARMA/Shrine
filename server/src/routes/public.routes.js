'use strict';

const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const { publicApiGate } = require('../middleware/publicApi');
const { publicLimiter } = require('../middleware/rateLimit');
const service = require('../services/public.service');

const router = express.Router();

const slugParam = z.object({ slug: z.string().min(1).max(200) });
const feedQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) });

// Every public route passes the gate first: enabled, GET only, CORS and cache headers.
router.use(publicApiGate);
router.use(publicLimiter);

router.get('/profile', asyncHandler(async (req, res) => res.json(await service.profile())));
router.get('/skills', asyncHandler(async (req, res) => res.json(await service.skills())));
router.get('/projects', asyncHandler(async (req, res) => res.json(await service.projects())));
router.get(
  '/projects/:slug',
  validate({ params: slugParam }),
  asyncHandler(async (req, res) => res.json(await service.project(req.params.slug)))
);
router.get('/achievements', asyncHandler(async (req, res) => res.json(await service.achievements())));
router.get('/contributions', asyncHandler(async (req, res) => res.json(await service.contributions())));
router.get('/milestones', asyncHandler(async (req, res) => res.json(await service.milestones())));
router.get(
  '/feed',
  validate({ query: feedQuery }),
  asyncHandler(async (req, res) => res.json(await service.feed(req.query.limit)))
);

// A shared link is not cacheable and is not for crawlers, so it sets its own headers
// after the gate's defaults.
router.get(
  '/share/:slug',
  validate({ params: slugParam }),
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.json(await service.shared(req.params.slug));
  })
);

module.exports = router;
