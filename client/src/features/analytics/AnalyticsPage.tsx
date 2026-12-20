import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { analyticsApi, dashboardApi } from '@/api/endpoints';
import { ApiRequestError, downloadExport } from '@/api/client';
import { useToday } from '@/hooks/useToday';
import { formatDay, percent, shiftDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { Heatmap } from '@/components/charts';
import { Badge, Button, Card, EmptyState, ErrorState, Metric, Spinner } from '@/components/ui';

const METRICS = [
  { value: 'activity', label: 'Activity' },
  { value: 'habits', label: 'Habits' },
  { value: 'problems', label: 'Problems' },
] as const;

type Metric = (typeof METRICS)[number]['value'];

const EXPORTS = [
  { types: 'dailyLogs', label: 'Journal (CSV)' },
  { types: 'habitEntries', label: 'Habit entries (CSV)' },
  { types: 'problems', label: 'Problems (CSV)' },
  { types: 'contributions', label: 'Contributions (CSV)' },
  { types: '', label: 'Everything (JSON)' },
] as const;

export function AnalyticsPage() {
  const { dayKey: todayKey } = useToday();
  const [metric, setMetric] = useState<Metric>('activity');
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const heatmapFrom = todayKey ? shiftDay(todayKey, -364) : null;
  const summaryFrom = todayKey ? shiftDay(todayKey, -29) : null;

  const heatmap = useQuery({
    queryKey: ['heatmap', heatmapFrom, todayKey, metric],
    queryFn: () => analyticsApi.heatmap(heatmapFrom as string, todayKey as string, metric),
    enabled: Boolean(heatmapFrom && todayKey),
  });

  const summary = useQuery({
    queryKey: ['analytics-summary', summaryFrom, todayKey],
    queryFn: () => analyticsApi.summary(summaryFrom as string, todayKey as string),
    enabled: Boolean(summaryFrom && todayKey),
  });

  async function runExport(types: string) {
    setBusy(types || 'all');
    setDownloadError(null);
    try {
      await downloadExport(types);
    } catch (caught) {
      setDownloadError(caught instanceof ApiRequestError ? caught.message : 'The export failed.');
    } finally {
      setBusy(null);
    }
  }

  const data = summary.data;

  return (
    <div>
      <PageHeader
        title="Analytics"
        description="The same records, counted differently. A year of activity, a month in numbers, and your data out in one click."
      />

      {downloadError ? <div className="mb-4"><ErrorState message={downloadError} /></div> : null}

      <Card className="mb-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-prose font-medium">A year of days</h2>
          <div className="flex rounded-control border border-line p-0.5">
            {METRICS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setMetric(option.value)}
                aria-pressed={metric === option.value}
                className={
                  'whitespace-nowrap rounded-[6px] px-2.5 py-1 text-data transition ' +
                  (metric === option.value ? 'bg-raised text-ink' : 'text-muted hover:text-ink')
                }
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {heatmap.isError ? (
          <ErrorState
            message={
              heatmap.error instanceof ApiRequestError ? heatmap.error.message : 'Could not load the heatmap.'
            }
            onRetry={() => void heatmap.refetch()}
          />
        ) : null}

        {heatmap.isLoading || !heatmap.data ? (
          <div className="flex items-center gap-2 text-prose text-muted">
            <Spinner /> Counting days…
          </div>
        ) : (
          <>
            <Heatmap days={heatmap.data.data} />
            <p className="mt-2 text-data text-muted">
              {heatmap.data.meta.total} in {heatmap.data.meta.days} days
              {heatmap.data.meta.capped ? ' (the window is capped at 400 days)' : ''}
            </p>
          </>
        )}
      </Card>

      <Card className="mb-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-prose font-medium">The last 30 days</h2>
          {data ? <Badge>{formatDay(data.from)} to {formatDay(data.to)}</Badge> : null}
        </div>

        {summary.isError ? (
          <ErrorState
            message={summary.error instanceof ApiRequestError ? summary.error.message : 'Could not load the summary.'}
            onRetry={() => void summary.refetch()}
          />
        ) : null}

        {summary.isLoading || !data ? (
          <div className="flex items-center gap-2 text-prose text-muted">
            <Spinner /> Adding it up…
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric
              label="Habits"
              value={data.habits.completed + '/' + data.habits.scheduled}
              detail={percent(data.habits.completionRate)}
            />
            <Metric label="Problems" value={String(data.problems.solved)} detail={data.problems.activeDays + ' active days'} />
            <Metric label="Journal" value={String(data.journal.days)} detail="days written" />
            <Metric label="Contributions" value={String(data.openSource.total)} detail={data.openSource.prsMerged + ' merged'} />
            <Metric label="Contests" value={String(data.contests.attended)} />
            <Metric label="Achievements" value={String(data.achievements.count)} />
            <Metric label="Projects" value={data.projects.completed + '/' + data.projects.total} detail="completed" />
            <Metric label="Skills" value={String(data.skills.total)} detail={data.learning.activeTopics + ' topics in progress'} />
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-prose font-medium">Take your data out</h2>
        <p className="mt-1 text-data text-muted">
          A CSV is one collection with its column order in the response headers. JSON is one envelope with a
          key per collection.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {EXPORTS.map((option) => (
            <Button
              key={option.label}
              variant="ghost"
              size="sm"
              loading={busy === (option.types || 'all')}
              onClick={() => void runExport(option.types)}
            >
              <Download className="h-3.5 w-3.5" />
              {option.label}
            </Button>
          ))}
        </div>
        {!data ? <EmptyState title="Nothing to export yet" body="Records appear here as soon as you write them." /> : null}
      </Card>
    </div>
  );
}
