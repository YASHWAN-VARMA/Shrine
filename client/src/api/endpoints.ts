import { api } from './client';
import type {
  Achievement,
  AchievementCategory,
  AchievementSuggestion,
  AnalyticsSummary,
  AuthResponse,
  Contest,
  Contribution,
  CpProblem,
  CpStats,
  Dashboard,
  Goal,
  GoalStatus,
  HeatmapResponse,
  OpenSourceStats,
  Organisation,
  Programme,
  Project,
  ProjectStatus,
  SessionSummary,
  Visibility,
  LearningRecord,
  LearningStatus,
  Platform,
  Skill,
  SkillStatus,
  DailyLog,
  DashboardToday,
  Habit,
  HabitEntry,
  HabitStats,
  HabitStatus,
  JournalDay,
  ListResponse,
  User,
} from './types';

// One typed function per endpoint. Components never build a URL or read a response
// field that is not in these types.

export const authApi = {
  login: (email: string, password: string) =>
    api.post<AuthResponse>('/auth/login', { email, password }),
  // Registration answers only while this instance holds no account. The server decides
  // that, so the form is offered from its answer rather than from a build-time flag.
  registrationStatus: () => api.get<{ open: boolean; reason: string | null }>('/auth/registration-status'),
  register: (body: { email: string; password: string; displayName: string }) =>
    api.post<AuthResponse>('/auth/register', body),
  logout: () => api.post<{ revoked: number }>('/auth/logout'),
  me: () => api.get<User>('/auth/me'),
};

export const dashboardApi = {
  today: () => api.get<DashboardToday>('/dashboard?range=today'),
  get: (range: 'today' | 'week' | 'month' | 'all') => api.get<Dashboard>('/dashboard?range=' + range),
};

export const journalApi = {
  getDay: (dayKey: string) => api.get<JournalDay>('/daily-logs/' + dayKey),
  saveDay: (dayKey: string, body: JournalWriteBody) =>
    api.put<DailyLog>('/daily-logs/' + dayKey, body),
  list: (from: string, to: string) =>
    api.get<ListResponse<DailyLog>>('/daily-logs?from=' + from + '&to=' + to + '&limit=50'),
  removeDay: (dayKey: string) => api.delete<{ removed: boolean }>('/daily-logs/' + dayKey),
};

export interface JournalWriteBody {
  title?: string | null;
  description?: string | null;
  highlights?: string[];
  challenges?: string[];
  notes?: string | null;
  mood?: number | null;
  energy?: number | null;
  tags?: string[];
}

export const habitsApi = {
  list: (includeArchived = false) =>
    api.get<{ data: Habit[] }>('/habits' + (includeArchived ? '?includeArchived=true' : '')),
  stats: (from: string, to: string) =>
    api.get<HabitStats>('/habits/stats?from=' + from + '&to=' + to),
  create: (body: { name: string; category?: string; frequency?: { type: string } }) =>
    api.post<Habit>('/habits', body),
  update: (id: string, body: { name?: string; category?: string; frequency?: { type: string } }) =>
    api.patch<Habit>('/habits/' + id, body),
  remove: (id: string) => api.delete<{ deleted: boolean }>('/habits/' + id),
  setEntry: (habitId: string, dayKey: string, body: { status: HabitStatus; value?: number; note?: string }) =>
    api.put<HabitEntry>('/habits/' + habitId + '/entries/' + dayKey, body),
  clearEntry: (habitId: string, dayKey: string) =>
    api.delete<{ removed: boolean }>('/habits/' + habitId + '/entries/' + dayKey),
};

export const platformsApi = {
  list: (includeArchived = false) =>
    api.get<{ data: Platform[] }>('/platforms' + (includeArchived ? '?includeArchived=true' : '')),
  create: (body: { name: string; kind?: string; module?: string; url?: string | null; handle?: string | null }) =>
    api.post<Platform>('/platforms', body),
  update: (
    id: string,
    body: { name?: string; kind?: string; module?: string; url?: string | null; handle?: string | null }
  ) => api.patch<Platform>('/platforms/' + id, body),
  remove: (id: string) => api.delete<{ deleted: boolean }>('/platforms/' + id),
  archive: (id: string) => api.post<Platform>('/platforms/' + id + '/archive'),
  unarchive: (id: string) => api.post<Platform>('/platforms/' + id + '/unarchive'),
};

export const skillsApi = {
  list: (params: { category?: string; status?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.category) search.set('category', params.category);
    if (params.status) search.set('status', params.status);
    const query = search.toString();
    return api.get<{ data: Skill[] }>('/skills' + (query ? '?' + query : ''));
  },
  create: (body: { name: string; category?: string; proficiency?: number }) =>
    api.post<Skill>('/skills', body),
  update: (id: string, body: { name?: string; category?: string; proficiency?: number }) =>
    api.patch<Skill>('/skills/' + id, body),
  remove: (id: string) => api.delete<{ deleted: boolean }>('/skills/' + id),
  changeStatus: (id: string, body: { status: SkillStatus; note?: string | null }) =>
    api.post<Skill>('/skills/' + id + '/status', body),
  setVisibility: (id: string, visibility: Visibility) =>
    api.patch<Skill>('/skills/' + id, { visibility }),
};

export const learningApi = {
  list: (params: { status?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.status) search.set('status', params.status);
    const query = search.toString();
    return api.get<{ data: LearningRecord[] }>('/learning' + (query ? '?' + query : ''));
  },
  create: (body: { topic: string; status?: string; goal?: string | null }) =>
    api.post<LearningRecord>('/learning', body),
  update: (id: string, body: { topic?: string; goal?: string | null; status?: LearningStatus }) =>
    api.patch<LearningRecord>('/learning/' + id, body),
  remove: (id: string) => api.delete<{ deleted: boolean }>('/learning/' + id),
  changeStatus: (id: string, body: { status: LearningStatus; note?: string | null }) =>
    api.post<LearningRecord>('/learning/' + id + '/status', body),
};

export const cpApi = {
  stats: (from: string, to: string) => api.get<CpStats>('/cp/stats?from=' + from + '&to=' + to),
  problems: (from: string, to: string, limit = 20) =>
    api.get<{ data: CpProblem[] }>('/cp/problems?from=' + from + '&to=' + to + '&limit=' + limit),
  contests: (from: string, to: string, limit = 10) =>
    api.get<{ data: Contest[] }>('/cp/contests?from=' + from + '&to=' + to + '&limit=' + limit),
  setContestVisibility: (id: string, visibility: Visibility) =>
    api.patch<Contest>('/cp/contests/' + id, { visibility }),
  removeProblem: (id: string) => api.delete<{ deleted: boolean }>('/cp/problems/' + id),
  updateProblem: (
    id: string,
    body: { problemName?: string; difficulty?: string; solvedOn?: string; topics?: string[]; problemUrl?: string | null }
  ) => api.patch<CpProblem>('/cp/problems/' + id, body),
  recordProblem: (body: {
    platformId: string;
    problemName: string;
    difficulty?: string;
    solvedOn: string;
    topics?: string[];
    problemUrl?: string | null;
  }) => api.post<CpProblem>('/cp/problems', body),
};

export interface ProgrammeWriteBody {
  name?: string;
  url?: string | null;
  cycle?: string | null;
  status?: string;
  applicationOpensOn?: string | null;
  applicationClosesOn?: string | null;
  notes?: string | null;
}

export interface OrganisationWriteBody {
  programmeId?: string;
  name?: string;
  githubOrgUrl?: string | null;
  repositoryUrls?: string[];
  technologies?: string[];
  status?: string;
  appliedOn?: string | null;
  resultOn?: string | null;
  mentorContacts?: { name: string; handle?: string | null; channel?: string | null; note?: string | null; contactedOn?: string | null }[];
  docsExplored?: string[];
  notes?: string | null;
}

export const openSourceApi = {
  programmes: () => api.get<{ data: Programme[] }>('/opensource/programmes'),
  createProgramme: (body: ProgrammeWriteBody) => api.post<Programme>('/opensource/programmes', body),
  updateProgramme: (id: string, body: ProgrammeWriteBody) =>
    api.patch<Programme>('/opensource/programmes/' + id, body),
  removeProgramme: (id: string) => api.delete<{ deleted: boolean }>('/opensource/programmes/' + id),
  organisations: () => api.get<{ data: Organisation[] }>('/opensource/organisations'),
  createOrganisation: (body: OrganisationWriteBody) => api.post<Organisation>('/opensource/organisations', body),
  updateOrganisation: (id: string, body: OrganisationWriteBody) =>
    api.patch<Organisation>('/opensource/organisations/' + id, body),
  removeOrganisation: (id: string) => api.delete<{ deleted: boolean }>('/opensource/organisations/' + id),
  contributions: (from: string, to: string, limit = 20) =>
    api.get<{ data: Contribution[] }>(
      '/opensource/contributions?from=' + from + '&to=' + to + '&limit=' + limit
    ),
  stats: (from: string, to: string) =>
    api.get<OpenSourceStats>('/opensource/stats?from=' + from + '&to=' + to),
  recordContribution: (body: {
    organisationId: string;
    kind: string;
    title: string;
    dayKey: string;
    url?: string | null;
  }) => api.post<Contribution>('/opensource/contributions', body),
  removeContribution: (id: string) => api.delete<{ deleted: boolean }>('/opensource/contributions/' + id),
  updateContribution: (
    id: string,
    body: { title?: string; kind?: string; dayKey?: string; url?: string | null }
  ) => api.patch<Contribution>('/opensource/contributions/' + id, body),
  setContributionVisibility: (id: string, visibility: Visibility) =>
    api.patch<Contribution>('/opensource/contributions/' + id, { visibility }),
};

export const projectsApi = {
  list: (status?: string) =>
    api.get<{ data: Project[] }>('/projects' + (status ? '?status=' + status : '')),
  create: (body: {
    name: string;
    summary: string;
    description?: string | null;
    technologies?: string[];
    repoUrl?: string | null;
    startedOn?: string | null;
  }) => api.post<Project>('/projects', body),
  update: (
    id: string,
    body: {
      name?: string;
      summary?: string;
      description?: string | null;
      technologies?: string[];
      repoUrl?: string | null;
      startedOn?: string | null;
    }
  ) => api.patch<Project>('/projects/' + id, body),
  remove: (id: string) => api.delete<{ deleted: boolean }>('/projects/' + id),
  changeStatus: (id: string, status: ProjectStatus) =>
    api.patch<Project>('/projects/' + id, { status }),
  setVisibility: (id: string, visibility: Visibility) =>
    api.patch<Project>('/projects/' + id, { visibility }),
};

export const achievementsApi = {
  list: (params: { category?: string; visibility?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.category) search.set('category', params.category);
    if (params.visibility) search.set('visibility', params.visibility);
    const query = search.toString();
    return api.get<{ data: Achievement[] }>('/achievements' + (query ? '?' + query : ''));
  },
  suggestions: () => api.get<{ data: AchievementSuggestion[] }>('/achievements/suggestions'),
  create: (body: { title: string; dayKey: string; category?: AchievementCategory; description?: string | null }) =>
    api.post<Achievement>('/achievements', body),
  update: (id: string, body: { title?: string; dayKey?: string; category?: AchievementCategory; description?: string | null }) =>
    api.patch<Achievement>('/achievements/' + id, body),
  remove: (id: string) => api.delete<{ deleted: boolean }>('/achievements/' + id),
  acceptSuggestion: (ruleKey: string) => api.post<Achievement>('/achievements/from-suggestion', { ruleKey }),
  setVisibility: (id: string, visibility: Visibility, shareSlug?: string | null) =>
    api.post<Achievement>('/achievements/' + id + '/visibility', { visibility, shareSlug: shareSlug ?? null }),
};

export const goalsApi = {
  list: (status?: string) => api.get<{ data: Goal[] }>('/goals' + (status ? '?status=' + status : '')),
  create: (body: { title: string; targetValue?: number | null; unit?: string | null; dueOn?: string | null }) =>
    api.post<Goal>('/goals', body),
  addProgress: (id: string, body: { dayKey: string; value: number; note?: string | null }) =>
    api.post<Goal>('/goals/' + id + '/progress', body),
  update: (id: string, body: { title?: string; targetValue?: number | null; unit?: string | null; dueOn?: string | null }) =>
    api.patch<Goal>('/goals/' + id, body),
  remove: (id: string) => api.delete<{ deleted: boolean }>('/goals/' + id),
  setStatus: (id: string, status: GoalStatus) => api.patch<Goal>('/goals/' + id, { status }),
};

export const analyticsApi = {
  heatmap: (from: string, to: string, metric: 'activity' | 'habits' | 'problems') =>
    api.get<HeatmapResponse>('/analytics/heatmap?from=' + from + '&to=' + to + '&metric=' + metric),
  summary: (from: string, to: string) => api.get<AnalyticsSummary>('/analytics/summary?from=' + from + '&to=' + to),
};

export const settingsApi = {
  updateProfile: (body: {
    displayName?: string;
    handle?: string | null;
    timezone?: string;
    weekStartsOn?: number;
    publicHeadline?: string | null;
    publicBio?: string | null;
    publicLinks?: { label: string; url: string }[];
  }) =>
    api.patch<User>('/auth/me', body),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    api.post<{ changed: boolean }>('/auth/password', body),
  sessions: () => api.get<{ data: SessionSummary[] }>('/auth/sessions'),
  revokeSession: (id: string) => api.delete<{ revoked: boolean }>('/auth/sessions/' + id),
};
