'use strict';

const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const authRoutes = require('./auth.routes');
const healthRoutes = require('./health.routes');
const habitRoutes = require('./habit.routes');
const dailyLogRoutes = require('./dailyLog.routes');
const platformRoutes = require('./platform.routes');
const skillRoutes = require('./skill.routes');
const learningRoutes = require('./learning.routes');
const cpRoutes = require('./cp.routes');
const opensourceRoutes = require('./opensource.routes');
const projectRoutes = require('./project.routes');
const achievementRoutes = require('./achievement.routes');
const goalRoutes = require('./goal.routes');
const insightsRoutes = require('./insights.routes');
const publicRoutes = require('./public.routes');

const router = express.Router();

// Ops endpoints sit outside the versioned API: they describe the process, not the data.
router.use('/', healthRoutes);

// The public API is mounted before requireAuth and carries no user: it reads published
// records for whoever holds the link, and its own gate decides whether it answers at all.
router.use('/public/v1', publicRoutes);

router.use('/api/v1/auth', authRoutes);

// Every feature module is mounted behind requireAuth here, once. A module cannot be
// added without protection by forgetting a middleware inside it.
router.use('/api/v1/habits', requireAuth, habitRoutes);
router.use('/api/v1/daily-logs', requireAuth, dailyLogRoutes);
router.use('/api/v1/platforms', requireAuth, platformRoutes);
router.use('/api/v1/skills', requireAuth, skillRoutes);
router.use('/api/v1/learning', requireAuth, learningRoutes);
router.use('/api/v1/cp', requireAuth, cpRoutes);
router.use('/api/v1/opensource', requireAuth, opensourceRoutes);
router.use('/api/v1/projects', requireAuth, projectRoutes);
router.use('/api/v1/achievements', requireAuth, achievementRoutes);
router.use('/api/v1/goals', requireAuth, goalRoutes);

// Cross-module read paths: dashboard, analytics, search, timeline, export. Mounted at
// the API root, so each route in the module carries requireAuth itself; a blanket
// middleware here would turn every unknown /api/v1 path into a 401 instead of a 404.
router.use('/api/v1', insightsRoutes);

module.exports = router;
