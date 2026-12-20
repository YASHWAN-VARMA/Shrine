import { api } from './client';
import type {
  AuthResponse,
  Contest,
  Contribution,
  CpProblem,
  CpStats,
  Dashboard,
  OpenSourceStats,
  Organisation,
  Programme,
  Project,
  ProjectStatus,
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
  changeStatus: (id: string, body: { status: SkillStatus; note?: string | null }) =>
    api.post<Skill>('/skills/' + id + '/status', body),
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
  changeStatus: (id: string, body: { status: LearningStatus; note?: string | null }) =>
    api.post<LearningRecord>('/learning/' + id + '/status', body),
};

export const cpApi = {
  stats: (from: string, to: string) => api.get<CpStats>('/cp/stats?from=' + from + '&to=' + to),
  problems: (from: string, to: string, limit = 20) =>
    api.get<{ data: CpProblem[] }>('/cp/problems?from=' + from + '&to=' + to + '&limit=' + limit),
  contests: (from: string, to: string, limit = 10) =>
    api.get<{ data: Contest[] }>('/cp/contests?from=' + from + '&to=' + to + '&limit=' + limit),
  recordProblem: (body: {
    platformId: string;
    problemName: string;
    difficulty?: string;
    solvedOn: string;
    topics?: string[];
    problemUrl?: string | null;
  }) => api.post<CpProblem>('/cp/problems', body),
};

export const openSourceApi = {
  programmes: () => api.get<{ data: Programme[] }>('/opensource/programmes'),
  organisations: () => api.get<{ data: Organisation[] }>('/opensource/organisations'),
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
  changeStatus: (id: string, status: ProjectStatus) =>
    api.patch<Project>('/projects/' + id, { status }),
};
