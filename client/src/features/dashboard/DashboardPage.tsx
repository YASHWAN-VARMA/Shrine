import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, BookOpen, CheckCircle2, Flame, GitPullRequest, Target, Trophy } from 'lucide-react';
import { dashboardApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { Dashboard } from '@/api/types';
import { formatDay, percent } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { BarCard, Heatmap } from '@/components/charts';
import { Badge, Card, EmptyState, ErrorState, Metric, Spinner } from '@/components/ui';
import { describeError } from '@/lib/formErrors';

const RANGES = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'all', label: 'All time' },
] as const;

type Range = (typeof RANGES)[number]['value'];

function GoalRow({ goal }: { goal: Dashboard['goals'][number] }) {
  const percentDone =
    goal.target && goal.target > 0 ? Math.min(100, Math.round((goal.current / goal.target) * 100)) : null;
  return (
    <li className="flex flex-col gap-1">
      {/* Stacked, not side by side: a goal title is a sentence, and truncating it to
          "500 problems by J…" tells the reader nothing. */}
      <span className="text-prose">{goal.title}</span>
      <span className="tabular text-data text-muted">
        {goal.current}
        {goal.target ? ' / ' + goal.target : ''}
        {goal.dueOn ? ' · by ' + formatDay(goal.dueOn) : ''}
      </span>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
        <div
          className="h-full rounded-full bg-accent"
          style={{ width: (percentDone ?? 0) + '%' }}
          aria-hidden
        />
      </div>
    </li>
  );
}

export function DashboardPage() {
  const [range, setRange] = useState<Range>('week');

  const dashboard = useQuery({
    queryKey: ['dashboard', range],
    queryFn: () => dashboardApi.get(range),
  });

  const data = dashboard.data;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={
          data
            ? 'Every number below is computed from your records between ' +
              formatDay(data.from) +
              ' and ' +
              formatDay(data.to) +
              '.'
            : 'Computed from your records, for the range you pick.'
        }
        actions={
          <div className="flex rounded-control border border-line p-0.5">
            {RANGES.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setRange(option.value)}
                className={
                  'whitespace-nowrap rounded-[6px] px-2.5 py-1 text-data transition ' +
                  (range === option.value ? 'bg-raised text-ink' : 'text-muted hover:text-ink')
                }
                aria-pressed={range === option.value}
              >
                {option.label}
              </button>
            ))}
          </div>
        }
      />

      {dashboard.isError ? (
        <ErrorState
          message={
            describeError(dashboard.error, 'Could not load the dashboard.')
          }
          onRetry={() => void dashboard.refetch()}
        />
      ) : null}

      {dashboard.isLoading ? (
        <div className="flex items-center gap-2 text-prose text-muted">
          <Spinner /> Adding up your records…
        </div>
      ) : null}

      {data ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric
              label="Habits"
              value={data.habits.completed + '/' + data.habits.scheduled}
              detail={percent(data.habits.completionRate) + ' of what was scheduled'}
            />
            <Metric label="Problems" value={String(data.problems.solved)} detail="solved in this range" />
            <Metric
              label="Merged PRs"
              value={String(data.openSource.prsMerged)}
              detail={data.openSource.contributions + ' contributions'}
            />
            <Metric label="Journal" value={String(data.journalDays)} detail="days written" />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-prose font-medium">Problems by difficulty</h2>
                <Badge>{data.problems.solved} total</Badge>
              </div>
              {data.problems.solved === 0 ? (
                <EmptyState title="Nothing solved in this range" body="Record a problem and it appears here." />
              ) : (
                <BarCard
                  data={Object.entries(data.problems.byDifficulty).map(([difficulty, count]) => ({
                    difficulty,
                    count,
                  }))}
                  xKey="difficulty"
                  yKey="count"
                />
              )}
            </Card>

            <Card>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-prose font-medium">Problems by platform</h2>
              </div>
              {data.problems.byPlatform.length === 0 ? (
                <EmptyState title="No platform activity" body="Problems are counted where they are recorded." />
              ) : (
                <BarCard
                  data={data.problems.byPlatform.map((row) => ({ platform: row.platform, count: row.count }))}
                  xKey="platform"
                  yKey="count"
                />
              )}
            </Card>
          </div>

          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-prose font-medium">Activity</h2>
              <span className="text-data text-muted">
                journal, habits, problems, contributions, achievements
              </span>
            </div>
            <Heatmap days={data.heatmap} />
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <div className="mb-3 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-muted" />
                <h2 className="text-prose font-medium">Habits</h2>
              </div>
              {data.habits.byHabit.length === 0 ? (
                <EmptyState title="No habits yet" body="Add one on the Habits screen and it appears here." />
              ) : (
                <ul className="flex flex-col gap-2">
                  {data.habits.byHabit.map((habit) => (
                    <li key={habit.habitId} className="flex items-center justify-between gap-3">
                      <span className="truncate text-prose">{habit.name}</span>
                      <span className="flex items-center gap-3 whitespace-nowrap text-data text-muted">
                        <span className="tabular">
                          {habit.completed}/{habit.scheduled}
                        </span>
                        <span className="flex items-center gap-1">
                          <Flame className="h-3.5 w-3.5" />
                          <span className="tabular">{habit.streak}</span>
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <div className="mb-3 flex items-center gap-2">
                <Target className="h-4 w-4 text-muted" />
                <h2 className="text-prose font-medium">Goals</h2>
              </div>
              {data.goals.length === 0 ? (
                <EmptyState title="No active goals" body="A goal keeps its own progress log." />
              ) : (
                <ul className="flex flex-col gap-3">
                  {data.goals.map((goal) => (
                    <GoalRow key={goal.id} goal={goal} />
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <div className="mb-3 flex items-center gap-2">
                <Trophy className="h-4 w-4 text-muted" />
                <h2 className="text-prose font-medium">Contests</h2>
              </div>
              {data.contests.length === 0 ? (
                <EmptyState title="No contests in this range" body="Contest results land here with their rating change." />
              ) : (
                <ul className="flex flex-col gap-2">
                  {data.contests.map((contest) => (
                    <li key={contest.contestId} className="flex items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-prose">{contest.name}</span>
                        <span className="text-data text-muted">
                          {contest.platform} · {formatDay(contest.dayKey)}
                        </span>
                      </span>
                      {contest.ratingDelta !== null ? (
                        <span
                          className={
                            'tabular flex items-center gap-0.5 text-data ' +
                            (contest.ratingDelta >= 0 ? 'text-accent' : 'text-danger')
                          }
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                          {contest.ratingDelta > 0 ? '+' : ''}
                          {contest.ratingDelta}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <div className="mb-3 flex items-center gap-2">
                <GitPullRequest className="h-4 w-4 text-muted" />
                <h2 className="text-prose font-medium">Open source</h2>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-prose">
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-muted">PRs opened</dt>
                  <dd className="tabular">{data.openSource.prsOpened}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-muted">PRs merged</dt>
                  <dd className="tabular">{data.openSource.prsMerged}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-muted">Issues</dt>
                  <dd className="tabular">{data.openSource.issuesOpened}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-muted">Contributions</dt>
                  <dd className="tabular">{data.openSource.contributions}</dd>
                </div>
              </dl>
            </Card>

            <Card>
              <div className="mb-3 flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-muted" />
                <h2 className="text-prose font-medium">Learning and skills</h2>
              </div>
              <p className="text-prose text-muted">
                {data.learning.activeTopics} topics in progress · {data.learning.milestonesCompleted} milestones
                · {data.skills.total} skills tracked
              </p>
              {data.learning.byTopic.length ? (
                <ul className="mt-2 flex flex-col gap-1">
                  {data.learning.byTopic.map((topic) => (
                    <li key={topic.id} className="flex items-center justify-between gap-3 text-prose">
                      <span className="truncate">{topic.topic}</span>
                      <span className="tabular text-data text-muted">{topic.milestones} milestones</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Card>
          </div>

          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-prose font-medium">Recent achievements</h2>
              <span className="text-data text-muted">{data.projects.total} projects tracked</span>
            </div>
            {data.achievements.length === 0 ? (
              <EmptyState title="No achievements in this range" body="What you earn is recorded here with its date." />
            ) : (
              <ul className="flex flex-col gap-1">
                {data.achievements.map((achievement) => (
                  <li key={achievement.id} className="flex items-center justify-between gap-3">
                    <span className="truncate text-prose">{achievement.title}</span>
                    <span className="whitespace-nowrap text-data text-muted">{formatDay(achievement.dayKey)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}
