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

const router = express.Router();

// Ops endpoints sit outside the versioned API: they describe the process, not the data.
router.use('/', healthRoutes);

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

module.exports = router;
