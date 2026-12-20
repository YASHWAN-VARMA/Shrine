import clsx from 'clsx';
import { NavLink, Outlet } from 'react-router-dom';
import {
  BookOpen,
  Boxes,
  CalendarDays,
  CheckCircle2,
  Compass,
  FolderGit2,
  GitPullRequest,
  GraduationCap,
  LayoutDashboard,
  LineChart,
  LogOut,
  Settings,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '@/store/auth';
import { Button } from '@/components/ui';
import { ErrorBoundary } from '@/components/ErrorBoundary';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  ready: boolean;
}

// The nav is the module list from ARCHITECTURE.md §5. `ready` is false for screens that
// are not built yet: the link is shown, muted, and the route says so plainly instead of
// pretending with an empty page.
const NAV: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, ready: true },
  { to: '/journal', label: 'Daily journal', icon: BookOpen, ready: true },
  { to: '/habits', label: 'Habits', icon: CheckCircle2, ready: true },
  { to: '/platforms', label: 'Platforms', icon: Boxes, ready: true },
  { to: '/skills', label: 'Skills', icon: Sparkles, ready: true },
  { to: '/learning', label: 'Learning', icon: GraduationCap, ready: true },
  { to: '/competitive', label: 'Competitive', icon: Trophy, ready: true },
  { to: '/open-source', label: 'Open source', icon: GitPullRequest, ready: true },
  { to: '/projects', label: 'Projects', icon: FolderGit2, ready: true },
  { to: '/achievements', label: 'Achievements', icon: Compass, ready: true },
  { to: '/goals', label: 'Goals', icon: Target, ready: true },
  { to: '/analytics', label: 'Analytics', icon: LineChart, ready: true },
  { to: '/settings', label: 'Settings', icon: Settings, ready: true },
];

export function Sidebar() {
  const { user, signOut } = useAuth();

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-line bg-surface">
      <div className="flex items-center gap-2 px-4 py-4">
        <CalendarDays className="h-5 w-5 text-accent" />
        <span className="text-prose font-semibold tracking-tight">Shrine</span>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 pb-4">
        <ul className="flex flex-col gap-0.5">
          {NAV.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.ready ? item.to : '/soon/' + item.to.slice(1)}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-2 rounded-control px-2 py-1.5 text-prose transition',
                    isActive ? 'bg-raised text-ink' : 'text-muted hover:bg-raised/60 hover:text-ink',
                    !item.ready && 'opacity-60'
                  )
                }
              >
                <item.icon className="h-4 w-4" />
                <span className="flex-1 truncate">{item.label}</span>
                {!item.ready ? <span className="text-[10px] uppercase tracking-wide">soon</span> : null}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="border-t border-line px-4 py-3">
        <p className="truncate text-data text-ink">{user?.displayName ?? 'Signed in'}</p>
        <p className="truncate text-data text-muted">{user?.email ?? ''}</p>
        <Button variant="subtle" size="sm" className="mt-2 px-0" onClick={() => void signOut()}>
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </Button>
      </div>
    </aside>
  );
}

export function AppShell() {
  return (
    <div className="flex h-full">
      <Sidebar />
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl px-6 py-8">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <header className="mb-6 flex items-start justify-between gap-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
        {description ? <p className="mt-1 text-prose text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function ComingSoon({ title }: { title: string }) {
  return (
    <div>
      <PageHeader title={title} />
      <div className="rounded-card border border-dashed border-line px-6 py-12 text-center">
        <p className="text-prose text-ink">This screen is not built yet.</p>
        <p className="mx-auto mt-2 max-w-md text-data text-muted">
          The API for it exists and is tested. The screens land in the next frontend phase, after
          Journal and Habits are done.
        </p>
      </div>
    </div>
  );
}
