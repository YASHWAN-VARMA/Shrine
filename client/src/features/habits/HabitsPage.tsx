import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Flame, Pencil, Plus, Trash2, Undo2, X } from 'lucide-react';
import { habitsApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { Habit, HabitCategory, HabitFrequencyType } from '@/api/types';
import { useToday } from '@/hooks/useToday';
import { percent, shiftDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { Badge, Button, Card, ConfirmDelete, EmptyState, ErrorState, Field, Input, Metric, selectClass, Spinner } from '@/components/ui';

const CATEGORIES: HabitCategory[] = ['routine', 'health', 'learning', 'practice', 'competition', 'custom'];
const FREQUENCIES: HabitFrequencyType[] = ['daily', 'weekly', 'occasional'];

const WINDOW_DAYS = 30;

export function HabitsPage() {
  const queryClient = useQueryClient();
  const { dayKey: todayKey, isLoading: todayLoading } = useToday();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<HabitCategory>('routine');
  const [frequency, setFrequency] = useState<HabitFrequencyType>('daily');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const from = todayKey ? shiftDay(todayKey, -(WINDOW_DAYS - 1)) : null;

  const habits = useQuery({
    queryKey: ['habits'],
    queryFn: () => habitsApi.list(),
    enabled: Boolean(todayKey),
  });

  const stats = useQuery({
    queryKey: ['habit-stats', from, todayKey],
    queryFn: () => habitsApi.stats(from as string, todayKey as string),
    enabled: Boolean(from && todayKey),
  });

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ['habits'] });
    void queryClient.invalidateQueries({ queryKey: ['habit-stats'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  }

  const toggle = useMutation({
    mutationFn: async (habit: Habit) => {
      if (habit.today.status === 'completed') {
        await habitsApi.clearEntry(habit._id, habit.today.dayKey);
        return;
      }
      await habitsApi.setEntry(habit._id, habit.today.dayKey, { status: 'completed' });
    },
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) => {
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not record that.');
    },
  });

  // The same form creates and edits. An edit keeps the habit's id, so its entries and its
  // streaks stay attached to it.
  const clearForm = () => {
    setEditingId(null);
    setName('');
    setCategory('routine');
    setFrequency('daily');
  };

  const create = useMutation({
    mutationFn: () => habitsApi.create({ name: name.trim(), category, frequency: { type: frequency } }),
    onSuccess: () => {
      clearForm();
      setError(null);
      invalidate();
    },
    onError: (caught) => {
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not create that habit.');
    },
  });

  const update = useMutation({
    mutationFn: () =>
      habitsApi.update(editingId as string, { name: name.trim(), category, frequency: { type: frequency } }),
    onSuccess: () => {
      clearForm();
      setError(null);
      invalidate();
    },
    onError: (caught) => {
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not save that habit.');
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => habitsApi.remove(id),
    onSuccess: () => {
      setConfirmingId(null);
      setError(null);
      invalidate();
    },
    onError: (caught) => {
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not delete that habit.');
    },
  });

  const startEdit = (habit: Habit) => {
    setEditingId(habit._id);
    setName(habit.name);
    setCategory(habit.category);
    setFrequency(habit.frequency.type);
    setError(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  if (todayLoading || !todayKey) {
    return (
      <div className="flex items-center gap-2 text-prose text-muted">
        <Spinner /> Loading today…
      </div>
    );
  }

  const rows = habits.data?.data ?? [];
  const statsById = new Map((stats.data?.habits ?? []).map((row) => [row.habitId, row]));
  const totals = stats.data?.totals;

  return (
    <div>
      <PageHeader
        title="Habits"
        description="A completion is one row for one day. Streaks and rates are computed from those rows, never stored."
      />

      {totals ? (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Metric label="Scheduled" value={String(totals.scheduled)} detail={'last ' + WINDOW_DAYS + ' days'} />
          <Metric label="Completed" value={String(totals.completed)} />
          <Metric label="Missed" value={String(totals.missed)} />
          <Metric label="Completion" value={percent(totals.completionRate)} />
        </div>
      ) : null}

      {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}

      {habits.isError ? (
        <ErrorState
          message={habits.error instanceof ApiRequestError ? habits.error.message : 'Could not load habits.'}
          onRetry={() => void habits.refetch()}
        />
      ) : null}

      {habits.isLoading ? (
        <div className="flex items-center gap-2 text-prose text-muted">
          <Spinner /> Loading habits…
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No habits yet"
          body="Add the first one below. A daily habit counts every day; an occasional one is never counted as missed."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((habit) => {
            const row = statsById.get(habit._id);
            const done = habit.today.status === 'completed';
            return (
              <li key={habit._id}>
                <Card className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => toggle.mutate(habit)}
                    disabled={toggle.isPending}
                    aria-pressed={done}
                    aria-label={done ? 'Undo ' + habit.name : 'Complete ' + habit.name}
                    className={
                      'flex h-8 w-8 items-center justify-center rounded-control border transition ' +
                      (done
                        ? 'border-accent bg-accent text-on-accent'
                        : 'border-line text-muted hover:border-accent/40 hover:text-ink')
                    }
                  >
                    {done ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-prose text-ink">{habit.name}</span>
                      <Badge>{habit.category}</Badge>
                      {habit.frequency.type !== 'daily' ? <Badge>{habit.frequency.type}</Badge> : null}
                    </div>
                    <p className="tabular mt-0.5 text-data text-muted">
                      {row
                        ? row.completed + '/' + row.scheduled + ' in the last ' + WINDOW_DAYS + ' days · ' + percent(row.completionRate)
                        : 'No history in this window'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 whitespace-nowrap text-data text-muted">
                    <Flame className="h-3.5 w-3.5" />
                    <span className="tabular">{row ? row.streak.current : 0}</span>
                    <span>{row && row.streak.current === 1 ? 'day streak' : 'days streak'}</span>
                  </div>

                  {done ? (
                    <Button variant="subtle" size="sm" onClick={() => toggle.mutate(habit)} title="Undo today">
                      <Undo2 className="h-3.5 w-3.5" />
                    </Button>
                  ) : null}
                  <Button
                    variant="subtle"
                    size="sm"
                    onClick={() => startEdit(habit)}
                    aria-label={'Edit ' + habit.name}
                    title="Edit this habit"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="subtle"
                    size="sm"
                    onClick={() => setConfirmingId(habit._id)}
                    aria-label={'Delete ' + habit.name}
                    title="Delete permanently"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                  {confirmingId === habit._id ? (
                    <div className="w-full">
                      <ConfirmDelete
                        what={habit.name}
                        detail="It disappears from every screen. Its daily entries are never deleted with it: if it still has any, the delete is refused and archiving is the way to keep them."
                        pending={remove.isPending}
                        onConfirm={() => remove.mutate(habit._id)}
                        onCancel={() => setConfirmingId(null)}
                      />
                    </div>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <div ref={formRef}>
      <Card className={editingId ? 'mt-6 border-accent/60' : 'mt-6'}>
        <h2 className="text-prose font-medium">{editingId ? 'Edit habit' : 'Add a habit'}</h2>
        <form
          className="mt-3 grid grid-cols-1 form-row gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_10rem_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim()) create.mutate();
          }}
        >
          <div className="min-w-0">
            <Field label="Name">
              <Input
                value={name}
                maxLength={80}
                placeholder="Name of the habit"
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
          </div>

          <Field label="Category">
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as HabitCategory)}
              className={selectClass + ' h-9 w-full text-prose'}
            >
              {CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Frequency">
            <select
              value={frequency}
              onChange={(event) => setFrequency(event.target.value as HabitFrequencyType)}
              className={selectClass + ' h-9 w-full text-prose'}
            >
              {FREQUENCIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Field>

          <div className="form-actions flex items-center gap-2 justify-self-start">
            <Button type="submit" loading={create.isPending || update.isPending} disabled={!name.trim()}>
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
          Renaming a habit later never rewrites an old entry: each entry keeps the name it was
          written under.
        </p>
      </Card>
      </div>
    </div>
  );
}
