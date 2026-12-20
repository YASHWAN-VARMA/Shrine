'use strict';

// A barrel so callers can require models in one line and so a missing model file is
// caught at boot rather than at first use.
const User = require('./User');
const Session = require('./Session');
const Habit = require('./Habit');
const HabitEntry = require('./HabitEntry');
const DailyLog = require('./DailyLog');
const Platform = require('./Platform');
const PlatformActivity = require('./PlatformActivity');
const Skill = require('./Skill');
const SkillMilestone = require('./SkillMilestone');
const LearningRecord = require('./LearningRecord');
const CompetitiveProgrammingRecord = require('./CompetitiveProgrammingRecord');
const ContestRecord = require('./ContestRecord');
const OpenSourceProgramme = require('./OpenSourceProgramme');
const Organisation = require('./Organisation');
const Contribution = require('./Contribution');
const Project = require('./Project');
const Achievement = require('./Achievement');
const Goal = require('./Goal');

module.exports = {
  User,
  Session,
  Habit,
  HabitEntry,
  DailyLog,
  Platform,
  PlatformActivity,
  Skill,
  SkillMilestone,
  LearningRecord,
  CompetitiveProgrammingRecord,
  ContestRecord,
  OpenSourceProgramme,
  Organisation,
  Contribution,
  Project,
  Achievement,
  Goal,
};
