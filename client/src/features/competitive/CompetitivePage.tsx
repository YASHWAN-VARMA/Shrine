import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2, Trophy, X } from 'lucide-react';
import { cpApi, platformsApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { Visibility } from '@/api/types';
import { useToday } from '@/hooks/useToday';
import { formatDay, percent, shiftDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { BarCard, LineCard } from '@/components/charts';
import { Badge, Button, Card, ConfirmDelete, DateInput, EmptyState, ErrorState, Field, Input, Metric, selectClass, Spinner, VisibilitySelect } from '@/components/ui';
import { describeError } from '@/lib/formErrors';

const DIFFICULTIES = ['easy', 'medium', 'hard', 'unrated'] as const;
const WINDOW_DAYS = 90;

export function CompetitivePage() {
  const queryClient = useQueryClient();
  const { dayKey: todayKey } = useToday();
  const [problemName, setProblemName] = useState('');
  const [platformId, setPlatformId] = useState('');
  const [difficulty, setDifficulty] = useState<(typeof DIFFICULTIES)[number]>('medium');
  const [solvedOn, setSolvedOn] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const from = todayKey ? shiftDay(todayKey, -(WINDOW_DAYS - 1)) : null;

  const stats = useQuery({
    queryKey: ['cp-stats', from, todayKey],
    queryFn: () => cpApi.stats(from as string, todayKey as string),
    enabled: Boolean(from && todayKey),
  });

  const problems = useQuery({
    queryKey: ['cp-problems', from, todayKey],
    queryFn: () => cpApi.problems(from as string, todayKey as string, 12),
    enabled: Boolean(from && todayKey),
  });

  const contests = useQuery({
    queryKey: ['cp-contests', from, todayKey],
    queryFn: () => cpApi.contests(from as string, todayKey as string, 6),
    enabled: Boolean(from && todayKey),
  });

  const platforms = useQuery({ queryKey: ['platforms'], queryFn: () => platformsApi.list() });

  // One form for both jobs. A problem stays on the platform it was recorded on: the server's
  // edit accepts the name, difficulty, day and topics, not a new platform.
  const clearForm = () => {
    setEditingId(null);
    setProblemName('');
    setDifficulty('medium');
  };

  const remove = useMutation({
    mutationFn: (id: string) => cpApi.removeProblem(id),
    onSuccess: () => {
      setConfirmingId(null);
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(describeError(caught, 'Could not delete that problem.')),
  });

  const startEdit = (problem: { _id: string; problemName: string; difficulty: string | null }) => {
    setEditingId(problem._id);
    setProblemName(problem.problemName);
    setDifficulty((problem.difficulty ?? 'unrated') as (typeof DIFFICULTIES)[number]);
    setError(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const cpPlatforms = (platforms.data?.data ?? []).filter(
    (platform) => platform.module === 'cp' || platform.kind === 'competitive'
  );

  const setContestVisibility = useMutation({
    mutationFn: (input: { id: string; visibility: Visibility }) =>
      cpApi.setContestVisibility(input.id, input.visibility),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(describeError(caught, 'Could not change visibility.')),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['cp-stats'] });
    void queryClient.invalidateQueries({ queryKey: ['cp-problems'] });
    void queryClient.invalidateQueries({ queryKey: ['cp-contests'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const record = useMutation({
    mutationFn: () =>
      cpApi.recordProblem({
        platformId: platformId || (cpPlatforms[0] ? cpPlatforms[0]._id : ''),
        problemName: problemName.trim(),
        difficulty,
        solvedOn: solvedOn || (todayKey as string),
      }),
    onSuccess: () => {
      setProblemName('');
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(describeError(caught, 'Could not record that problem.')),
  });

  const update = useMutation({
    mutationFn: () =>
      cpApi.updateProblem(editingId as string, {
        problemName: problemName.trim(),
        difficulty,
      }),
    onSuccess: () => {
      clearForm();
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(describeError(caught, 'Could not save that problem.')),
  });

  const data = stats.data;

  return (
    <div>
      <PageHeader
        title="Competitive programming"
        description="Problems and contests live in their own records here, which is why the dashboard counts them once."
      />

      {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}

      {stats.isError ? (
        <ErrorState
          message={describeError(stats.error, 'Could not load the stats.')}
          onRetry={() => void stats.refetch()}
        />
      ) : null}

      {stats.isLoading || !data ? (
        <div className="flex items-center gap-2 text-prose text-muted">
          <Spinner /> Adding up problems and contests…
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-3">
            <Metric label="Problems" value={String(data.totals.problems)} detail={'last ' + WINDOW_DAYS + ' days'} />
            <Metric label="Contests" value={String(data.totals.contests)} />
            <Metric label="Active days" value={String(data.totals.activeDays)} detail={percent(data.totals.activeDays / WINDOW_DAYS) + ' of the window'} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <h2 className="mb-3 text-prose font-medium">Problems over time</h2>
              {data.problemsOverTime.length === 0 ? (
                <EmptyState title="No problems yet" body="Record one below and the series starts." />
              ) : (
                <LineCard
                  data={data.problemsOverTime.map((row) => ({ dayKey: row.dayKey.slice(5), count: row.count }))}
                  xKey="dayKey"
                  yKey="count"
                />
              )}
            </Card>

            <Card>
              <h2 className="mb-3 text-prose font-medium">By difficulty</h2>
              {data.byDifficulty.length === 0 ? (
                <EmptyState title="Nothing to group yet" body="Difficulty comes from the record itself." />
              ) : (
                <BarCard
                  data={data.byDifficulty.map((row) => ({ difficulty: row.difficulty, count: row.count }))}
                  xKey="difficulty"
                  yKey="count"
                />
              )}
            </Card>
          </div>

          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-prose font-medium">Rating</h2>
              <span className="text-data text-muted">every point is a contest you recorded</span>
            </div>
            {data.ratingSeries.length === 0 ? (
              <EmptyState title="No rated contests yet" body="A contest with a rating before and after draws this line." />
            ) : (
              <div className="flex flex-col gap-3">
                {data.ratingSeries.map((series) => (
                  <div key={series.platformId}>
                    <p className="mb-1 text-data text-muted">{series.platform}</p>
                    <LineCard
                      data={series.points.map((point) => ({ dayKey: point.dayKey.slice(5), rating: point.rating }))}
                      xKey="dayKey"
                      yKey="rating"
                      height={140}
                      domain={['dataMin - 100', 'dataMax + 100']}
                    />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <h2 className="mb-3 text-prose font-medium">Recent problems</h2>
              {(problems.data?.data ?? []).length === 0 ? (
                <EmptyState title="Nothing in this window" body="Problems appear here with the day they were solved." />
              ) : (
                <ul className="flex flex-col gap-2">
                  {(problems.data?.data ?? []).map((problem) => (
                    <li key={problem._id} className="flex flex-col gap-2">
                      <span className="min-w-0">
                        <span className="block truncate text-prose">{problem.problemName}</span>
                        <span className="text-data text-muted">
                          {problem.platformName} · {formatDay(problem.solvedOn)}
                          {problem.isRevisit ? ' · revisit' : ''}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        {problem.difficulty ? <Badge>{problem.difficulty}</Badge> : null}
                        <Button
                          variant="subtle"
                          size="sm"
                          onClick={() => startEdit(problem)}
                          aria-label={'Edit ' + problem.problemName}
                          title="Edit this problem"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="subtle"
                          size="sm"
                          onClick={() => setConfirmingId(problem._id)}
                          aria-label={'Delete ' + problem.problemName}
                          title="Delete permanently"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </span>
                      {confirmingId === problem._id ? (
                        <ConfirmDelete
                          what={problem.problemName}
                          detail="It disappears from every screen, and stops counting towards the problems and the difficulty chart."
                          pending={remove.isPending}
                          onConfirm={() => remove.mutate(problem._id)}
                          onCancel={() => setConfirmingId(null)}
                        />
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <div className="mb-3 flex items-center gap-2">
                <Trophy className="h-4 w-4 text-muted" />
                <h2 className="text-prose font-medium">Contests</h2>
              </div>
              {(contests.data?.data ?? []).length === 0 ? (
                <EmptyState title="No contests in this window" body="A contest keeps its rank and rating change." />
              ) : (
                <ul className="flex flex-col gap-2">
                  {(contests.data?.data ?? []).map((contest) => (
                    <li key={contest._id} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-3">
                        <span className="truncate text-prose">{contest.name}</span>
                        <span className="flex shrink-0 items-center gap-2">
                          {contest.ratingDelta !== null ? (
                            <span
                              className={
                                'tabular text-data ' + (contest.ratingDelta >= 0 ? 'text-accent' : 'text-danger')
                              }
                            >
                              {contest.ratingDelta > 0 ? '+' : ''}
                              {contest.ratingDelta}
                            </span>
                          ) : null}
                          <VisibilitySelect
                            value={contest.visibility}
                            label={'Visibility for ' + contest.name}
                            disabled={setContestVisibility.isPending}
                            onChange={(visibility) => setContestVisibility.mutate({ id: contest._id, visibility })}
                          />
                        </span>
                      </div>
                      <span className="text-data text-muted">
                        {contest.platformName} · {formatDay(contest.dayKey)}
                        {contest.rank ? ' · rank ' + contest.rank : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card>
            <h2 className="text-prose font-medium">{editingId ? 'Edit problem' : 'Record a problem'}</h2>
            {cpPlatforms.length === 0 ? (
              <p className="mt-2 text-data text-muted">
                Add a competitive platform on the Platforms screen first; a problem belongs to one.
              </p>
            ) : (
              <div ref={formRef}>
              <form
                className="mt-3 grid grid-cols-1 form-row gap-3 sm:grid-cols-[minmax(0,1.4fr)_10rem_10rem_10rem_auto]"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!problemName.trim()) return;
                  if (editingId) update.mutate();
                  else record.mutate();
                }}
              >
                <Field label="Problem">
                  <Input
                    value={problemName}
                    maxLength={200}
                    placeholder="Problem name"
                    onChange={(event) => setProblemName(event.target.value)}
                  />
                </Field>
                <Field label="Platform">
                  <select
                    value={platformId || (cpPlatforms[0] ? cpPlatforms[0]._id : '')}
                    onChange={(event) => setPlatformId(event.target.value)}
                    disabled={Boolean(editingId)}
                    title={editingId ? 'A problem stays on the platform it was recorded on' : undefined}
                    className={selectClass + ' h-9 w-full text-prose'}
                  >
                    {cpPlatforms.map((platform) => (
                      <option key={platform._id} value={platform._id}>
                        {platform.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Solved on" hint="Defaults to today">
                  <DateInput value={solvedOn} onChange={(event) => setSolvedOn(event.target.value)} />
                </Field>
                <Field label="Difficulty">
                  <select
                    value={difficulty}
                    onChange={(event) => setDifficulty(event.target.value as (typeof DIFFICULTIES)[number])}
                    className={selectClass + ' h-9 w-full text-prose'}
                  >
                    {DIFFICULTIES.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="form-actions flex items-center gap-2 justify-self-start">
                  <Button
                    type="submit"
                    loading={record.isPending || update.isPending}
                    disabled={!problemName.trim()}
                  >
                    {editingId ? null : <Plus className="h-3.5 w-3.5" />}
                    {editingId ? 'Save' : 'Record'}
                  </Button>
                  {editingId ? (
                    <Button type="button" variant="subtle" onClick={clearForm}>
                      <X className="h-3.5 w-3.5" />
                      Cancel
                    </Button>
                  ) : null}
                </div>
              </form>
              </div>
            )}
            <p className="mt-2 text-data text-muted">
              The same problem cannot be recorded twice on the same platform; a deliberate re-solve is its own record.
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}
