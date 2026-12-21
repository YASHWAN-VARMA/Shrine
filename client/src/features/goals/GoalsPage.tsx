import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Target, Trash2, X } from 'lucide-react';
import { goalsApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { Goal, GoalStatus } from '@/api/types';
import { useToday } from '@/hooks/useToday';
import { formatDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { Badge, Button, Card, ConfirmDelete, EmptyState, ErrorState, Field, Input, selectClass, Spinner } from '@/components/ui';

const STATUSES: GoalStatus[] = ['active', 'paused', 'achieved', 'missed', 'abandoned'];

const tone = (status: GoalStatus) =>
  status === 'achieved' ? ('accent' as const) : status === 'missed' || status === 'abandoned' ? ('danger' as const) : ('neutral' as const);

export function GoalsPage() {
  const queryClient = useQueryClient();
  const { dayKey: todayKey } = useToday();
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [unit, setUnit] = useState('');
  const [dueOn, setDueOn] = useState('');
  const [progressFor, setProgressFor] = useState<string | null>(null);
  const [progressValue, setProgressValue] = useState('');
  const [progressNote, setProgressNote] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const goals = useQuery({ queryKey: ['goals'], queryFn: () => goalsApi.list() });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['goals'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const clearForm = () => {
    setEditingId(null);
    setTitle('');
    setTarget('');
    setUnit('');
    setDueOn('');
  };

  const create = useMutation({
    mutationFn: () =>
      goalsApi.create({
        title: title.trim(),
        targetValue: target.trim() ? Number(target) : null,
        unit: unit.trim() ? unit.trim() : null,
        dueOn: dueOn.trim() ? dueOn.trim() : null,
      }),
    onSuccess: () => {
      clearForm();
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not create that goal.'),
  });

  // One form for both jobs. Status and progress keep their own controls in the row, because
  // both append to the goal's history rather than overwriting it.
  const update = useMutation({
    mutationFn: () =>
      goalsApi.update(editingId as string, {
        title: title.trim(),
        targetValue: target.trim() ? Number(target) : null,
        unit: unit.trim() ? unit.trim() : null,
        dueOn: dueOn.trim() ? dueOn.trim() : null,
      }),
    onSuccess: () => {
      clearForm();
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not save that goal.'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => goalsApi.remove(id),
    onSuccess: () => {
      setConfirmingId(null);
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not delete that goal.'),
  });

  const startEdit = (goal: Goal) => {
    setEditingId(goal._id);
    setTitle(goal.title);
    setTarget(goal.targetValue === null ? '' : String(goal.targetValue));
    setUnit(goal.unit ?? '');
    setDueOn(goal.dueOn ?? '');
    setError(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const addProgress = useMutation({
    mutationFn: (input: { goal: Goal; value: number }) =>
      goalsApi.addProgress(input.goal._id, {
        dayKey: todayKey as string,
        value: input.value,
        note: progressNote.trim() ? progressNote.trim() : null,
      }),
    onSuccess: () => {
      setProgressFor(null);
      setProgressValue('');
      setProgressNote('');
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not add that progress.'),
  });

  const changeStatus = useMutation({
    mutationFn: (input: { goal: Goal; status: GoalStatus }) => goalsApi.setStatus(input.goal._id, input.status),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not change that status.'),
  });

  const rows = goals.data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Goals"
        description="Progress is a log, not a field: the current value is the last entry, so a wrong number is corrected by appending a right one."
      />

      {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}

      {goals.isError ? (
        <ErrorState
          message={goals.error instanceof ApiRequestError ? goals.error.message : 'Could not load goals.'}
          onRetry={() => void goals.refetch()}
        />
      ) : null}

      {goals.isLoading ? (
        <div className="flex items-center gap-2 text-prose text-muted">
          <Spinner /> Loading goals…
        </div>
      ) : rows.length === 0 ? (
        <EmptyState title="No goals yet" body="A goal with a target and a due date keeps its own progress log." />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((goal) => (
            <li key={goal._id}>
              <Card className="flex flex-col gap-2">
                <div className="flex items-start gap-3">
                  <Target className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-prose text-ink">{goal.title}</span>
                      <Badge tone={tone(goal.status)}>{goal.status}</Badge>
                      <Badge>{goal.scope}</Badge>
                    </div>
                    <p className="tabular mt-1 text-data text-muted">
                      {goal.current}
                      {goal.targetValue !== null ? ' / ' + goal.targetValue : ''}
                      {goal.unit ? ' ' + goal.unit : ''}
                      {goal.dueOn ? ' · due ' + formatDay(goal.dueOn) : ''}
                      {' · ' + goal.entries + (goal.entries === 1 ? ' entry' : ' entries')}
                    </p>
                  </div>
                  <select
                    value={goal.status}
                    onChange={(event) => changeStatus.mutate({ goal, status: event.target.value as GoalStatus })}
                    className={selectClass + ' h-8 text-data'}
                    aria-label={'Status for ' + goal.title}
                  >
                    {STATUSES.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="subtle"
                    size="sm"
                    onClick={() => startEdit(goal)}
                    aria-label={'Edit ' + goal.title}
                    title="Edit this goal"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="subtle"
                    size="sm"
                    onClick={() => setConfirmingId(goal._id)}
                    aria-label={'Delete ' + goal.title}
                    title="Delete permanently"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                  {confirmingId === goal._id ? (
                    <div className="w-full">
                      <ConfirmDelete
                        what={goal.title}
                        detail="It disappears from every screen, with every progress entry recorded against it."
                        pending={remove.isPending}
                        onConfirm={() => remove.mutate(goal._id)}
                        onCancel={() => setConfirmingId(null)}
                      />
                    </div>
                  ) : null}
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: (goal.percentComplete ?? 0) + '%' }}
                    aria-hidden
                  />
                </div>

                {progressFor === goal._id ? (
                  <form
                    className="flex flex-wrap form-row gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const value = Number(progressValue);
                      if (!Number.isNaN(value)) addProgress.mutate({ goal, value });
                    }}
                  >
                    <Field label="New value">
                      <Input
                        value={progressValue}
                        inputMode="numeric"
                        placeholder="0"
                        className="w-28"
                        onChange={(event) => setProgressValue(event.target.value)}
                      />
                    </Field>
                    <Field label="Note">
                      <Input
                        value={progressNote}
                        placeholder="Optional"
                        onChange={(event) => setProgressNote(event.target.value)}
                      />
                    </Field>
                    <Button type="submit" loading={addProgress.isPending}>
                      Add entry
                    </Button>
                    <Button type="button" variant="subtle" onClick={() => setProgressFor(null)}>
                      Cancel
                    </Button>
                  </form>
                ) : (
                  <div>
                    <Button variant="ghost" size="sm" onClick={() => setProgressFor(goal._id)}>
                      <Plus className="h-3.5 w-3.5" />
                      Add progress
                    </Button>
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}

      <div ref={formRef}>
      <Card className={editingId ? 'mt-6 border-accent/60' : 'mt-6'}>
        <h2 className="text-prose font-medium">{editingId ? 'Edit goal' : 'Add a goal'}</h2>
        <form
          className="mt-3 grid grid-cols-1 form-row gap-3 sm:grid-cols-[minmax(0,1.6fr)_auto_auto_auto_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            if (title.trim()) create.mutate();
          }}
        >
          <Field label="Goal">
            <Input value={title} maxLength={200} placeholder="What you are aiming at" onChange={(event) => setTitle(event.target.value)} />
          </Field>
          {/* Widths live on a wrapper, not on the input: `w-full` on the primitive and a
              width in className are the same specificity, so which one wins depends on
              stylesheet order rather than on what the form asked for. */}
          <div className="w-24">
            <Field label="Target">
              <Input value={target} inputMode="numeric" placeholder="500" onChange={(event) => setTarget(event.target.value)} />
            </Field>
          </div>
          <div className="w-28">
            <Field label="Unit">
              <Input value={unit} maxLength={24} placeholder="problems" onChange={(event) => setUnit(event.target.value)} />
            </Field>
          </div>
          <div className="w-32">
            <Field label="Due">
              <Input value={dueOn} placeholder="2027-06-30" onChange={(event) => setDueOn(event.target.value)} />
            </Field>
          </div>
          <div className="form-actions flex items-center gap-2 justify-self-start">
            <Button type="submit" loading={create.isPending || update.isPending} disabled={!title.trim()}>
              {editingId ? null : <Plus className="h-3.5 w-3.5" />}
              {editingId ? 'Save' : 'Add'}
            </Button>
            {editingId ? (
              <Button type="button" variant="subtle" onClick={clearForm}>
                <X className="h-3.5 w-3.5" />
                Cancel
              </Button>
            ) : null}
          </div>
        </form>
        <p className="mt-2 text-data text-muted">
          Reaching the target closes the goal. A correction is a new entry, and the mistake stays visible.
        </p>
      </Card>
      </div>
    </div>
  );
}
