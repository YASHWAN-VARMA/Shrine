import { api } from './client';
import type {
  AuthResponse,
  Dashboard,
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
