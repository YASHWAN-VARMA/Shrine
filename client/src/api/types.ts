// Mirrors the shapes the API returns (API.md §4). Hand-written for now; the plan is to
// generate these from an OpenAPI document once there is a second consumer.

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
  };
}

export interface User {
  _id: string;
  email: string;
  displayName: string;
  handle: string | null;
  timezone: string;
  weekStartsOn: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
}

export type HabitStatus = 'completed' | 'missed' | 'skipped';

export type HabitFrequencyType = 'daily' | 'weekly' | 'monthly' | 'custom' | 'occasional';

export type HabitCategory =
  | 'routine'
  | 'health'
  | 'learning'
  | 'practice'
  | 'competition'
  | 'custom';

export interface Habit {
  _id: string;
  name: string;
  slug: string;
  description: string | null;
  category: HabitCategory;
  frequency: {
    type: HabitFrequencyType;
    timesPerWeek: number | null;
    timesPerMonth: number | null;
    daysOfWeek: number[];
  };
  targetValue: number | null;
  unit: string | null;
  allowMultiplePerDay: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  today: {
    dayKey: string;
    status: HabitStatus | null;
    value: number | null;
    note: string | null;
  };
}

export interface HabitStreak {
  current: number;
  longest: number;
  lastCompletedOn: string | null;
}

export interface HabitStatRow {
  habitId: string;
  name: string;
  category: HabitCategory;
  archived: boolean;
  scheduled: number;
  completed: number;
  missed: number;
  skipped: number;
  completionRate: number | null;
  streak: HabitStreak;
}

export interface HabitStats {
  from: string;
  to: string;
  weekStartsOn: number;
  totals: {
    scheduled: number;
    completed: number;
    missed: number;
    skipped: number;
    completionRate: number | null;
  };
  habits: HabitStatRow[];
}

export interface HabitEntry {
  _id: string;
  habitId: string;
  dayKey: string;
  status: HabitStatus;
  value: number | null;
  note: string | null;
  habitName: string;
}

export interface DailyLog {
  _id: string;
  dayKey: string;
  dayStart: string;
  title: string | null;
  description: string | null;
  highlights: string[];
  challenges: string[];
  notes: string | null;
  mood: number | null;
  energy: number | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface JournalDay {
  dayKey: string;
  exists: boolean;
  log: DailyLog | null;
  timeZone?: string;
}

export interface DashboardToday {
  range: string;
  from: string;
  to: string;
  today: { dayKey: string; hasLog: boolean; mood: number | null; energy: number | null };
}

export interface HeatmapDay {
  dayKey: string;
  value: number;
  breakdown: {
    journal: number;
    habits: number;
    problems: number;
    contributions: number;
    achievements: number;
  };
}

export interface Dashboard {
  range: 'today' | 'week' | 'month' | 'all';
  from: string;
  to: string;
  today: { dayKey: string; hasLog: boolean; mood: number | null; energy: number | null };
  habits: {
    scheduled: number;
    completed: number;
    missed: number;
    skipped: number;
    completionRate: number | null;
    byHabit: { habitId: string; name: string; scheduled: number; completed: number; streak: number }[];
  };
  problems: {
    solved: number;
    byDifficulty: Record<string, number>;
    byPlatform: { platform: string; count: number }[];
  };
  contests: { contestId: string; name: string; platform: string; dayKey: string; ratingDelta: number | null }[];
  openSource: { prsOpened: number; prsMerged: number; issuesOpened: number; contributions: number };
  learning: {
    activeTopics: number;
    milestonesCompleted: number;
    byTopic: { id: string; topic: string; status: string; milestones: number }[];
  };
  skills: { total: number; byStatus: Record<string, number> };
  projects: { total: number; ongoing: number; completed: number };
  achievements: { id: string; title: string; dayKey: string }[];
  goals: { id: string; title: string; current: number; target: number | null; dueOn: string | null }[];
  journalDays: number;
  heatmap: HeatmapDay[];
}

export interface ListResponse<T> {
  data: T[];
  meta: { limit: number; nextCursor: string | null; hasMore: boolean };
}

export interface Platform {
  _id: string;
  name: string;
  slug: string;
  kind: 'competitive' | 'developer' | 'opensource' | 'learning' | 'custom';
  module: 'activity' | 'cp' | 'github' | 'opensource';
  url: string | null;
  handle: string | null;
  description: string | null;
  activityTypes: { key: string; label: string; unit: string | null; valueType: string; retiredAt: string | null }[];
  archivedAt: string | null;
  activityCount: number;
  lastActivityOn: string | null;
}

export type SkillStatus = 'interested' | 'learning' | 'practicing' | 'familiar' | 'proficient' | 'advanced';
export type SkillCategory =
  | 'language'
  | 'frontend'
  | 'backend'
  | 'database'
  | 'ai-ml'
  | 'cs-fundamentals'
  | 'tooling'
  | 'other';

export interface Skill {
  _id: string;
  name: string;
  slug: string;
  category: SkillCategory;
  status: SkillStatus;
  proficiency: number | null;
  startedOn: string | null;
  lastPracticedOn: string | null;
  notes: string | null;
  statusHistory: { from: string | null; to: string; changedAt: string; note: string | null }[];
}

export type LearningStatus = 'queued' | 'learning' | 'paused' | 'completed' | 'dropped';

export interface LearningRecord {
  _id: string;
  topic: string;
  slug: string;
  status: LearningStatus;
  goal: string | null;
  startedOn: string | null;
  targetOn: string | null;
  completedOn: string | null;
  tags: string[];
  notes: string | null;
  milestones: { _id: string; title: string; dayKey: string | null }[];
  statusHistory: { from: string | null; to: string; changedAt: string; note: string | null }[];
}
