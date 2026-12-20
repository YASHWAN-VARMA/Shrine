import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/store/auth';
import { AppShell, ComingSoon } from '@/components/layout';
import { Spinner } from '@/components/ui';
import { LoginPage } from '@/features/auth/LoginPage';
import { JournalPage } from '@/features/journal/JournalPage';
import { HabitsPage } from '@/features/habits/HabitsPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { PlatformsPage } from '@/features/platforms/PlatformsPage';
import { SkillsPage } from '@/features/skills/SkillsPage';
import { LearningPage } from '@/features/learning/LearningPage';
import { CompetitivePage } from '@/features/competitive/CompetitivePage';
import { OpenSourcePage } from '@/features/opensource/OpenSourcePage';
import { ProjectsPage } from '@/features/projects/ProjectsPage';
import { AchievementsPage } from '@/features/achievements/AchievementsPage';
import { GoalsPage } from '@/features/goals/GoalsPage';
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';

// Routes for the screens that exist, and an honest placeholder for the rest. Auth is
// handled here rather than with a redirect component: while the session is being
// restored there is nothing to redirect to yet.
export function AppRoutes() {
  const { status } = useAuth();

  if (status === 'loading') {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-prose text-muted">
        <Spinner /> Restoring your session…
      </div>
    );
  }

  if (status === 'signed-out') {
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Navigate to="/journal" replace />} />
        <Route path="journal" element={<JournalPage />} />
        <Route path="habits" element={<HabitsPage />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="platforms" element={<PlatformsPage />} />
        <Route path="skills" element={<SkillsPage />} />
        <Route path="learning" element={<LearningPage />} />
        <Route path="competitive" element={<CompetitivePage />} />
        <Route path="open-source" element={<OpenSourcePage />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="achievements" element={<AchievementsPage />} />
        <Route path="goals" element={<GoalsPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="soon/*" element={<ComingSoon title="Not built yet" />} />
        <Route path="*" element={<ComingSoon title="Page not found" />} />
      </Route>
    </Routes>
  );
}
