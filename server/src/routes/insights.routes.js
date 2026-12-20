'use strict';

const express = require('express');
const validate = require('../middleware/validate');
const requireAuth = require('../middleware/requireAuth');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/insights.controller');
const {
  dashboardQuery,
  heatmapQuery,
  summaryQuery,
  searchQuery,
  timelineQuery,
  exportQuery,
} = require('../validators/insights.validator');

// The read paths that span modules: the dashboard, analytics, search, the timeline and
// exports. They are mounted at the API root rather than under a module prefix because
// none of them belongs to a single module. That means requireAuth sits on each route
// here rather than once at the mount point: a blanket middleware at /api/v1 would
// answer 401 for an unknown path that should be a 404.
const router = express.Router();

router.get('/dashboard', requireAuth, validate({ query: dashboardQuery }), asyncHandler(controller.dashboard));
router.get('/analytics/heatmap', requireAuth, validate({ query: heatmapQuery }), asyncHandler(controller.heatmap));
router.get('/analytics/summary', requireAuth, validate({ query: summaryQuery }), asyncHandler(controller.summary));
router.get('/search', requireAuth, validate({ query: searchQuery }), asyncHandler(controller.search));
router.get('/timeline', requireAuth, validate({ query: timelineQuery }), asyncHandler(controller.timeline));
router.get('/export', requireAuth, validate({ query: exportQuery }), asyncHandler(controller.exportData));

module.exports = router;
