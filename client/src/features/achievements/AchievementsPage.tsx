import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Pencil, Plus, Sparkle, Trash2, X } from 'lucide-react';
import { achievementsApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { AchievementCategory, Visibility } from '@/api/types';
import { useToday } from '@/hooks/useToday';
import { formatDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { Badge, Button, Card, ConfirmDelete, DateInput, EmptyState, ErrorState, Field, Input, selectClass, Spinner, VisibilitySelect } from '@/components/ui';
import { describeError } from '@/lib/formErrors';

const CATEGORIES: AchievementCategory[] = ['competitive', 'opensource', 'project', 'learning', 'skill', 'award', 'other'];
export function AchievementsPage() {
  const queryClient = useQueryClient();
  const { dayKey: todayKey } = useToday();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<AchievementCategory>('competitive');
  const [day, setDay] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const achievements = useQuery({ queryKey: ['achievements'], queryFn: () => achievementsApi.list() });
  const suggestions = useQuery({
    queryKey: ['achievement-suggestions'],
    queryFn: () => achievementsApi.suggestions(),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['achievements'] });
    void queryClient.invalidateQueries({ queryKey: ['achievement-suggestions'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  // One form for both jobs. An edit rewrites the title and category and leaves the day the
  // achievement belongs to alone, so it stays where it happened.
  const clearForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('competitive');
    setDay('');
  };

  const create = useMutation({
    mutationFn: () =>
      achievementsApi.create({ title: title.trim(), category, dayKey: day || (todayKey as string) }),
    onSuccess: () => {
      clearForm();
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(describeError(caught, 'Could not record that achievement.')),
  });

  const update = useMutation({
    mutationFn: () => achievementsApi.update(editingId as string, { title: title.trim(), category }),
    onSuccess: () => {
      clearForm();
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(describeError(caught, 'Could not save that achievement.')),
  });

  const remove = useMutation({
    mutationFn: (id: string) => achievementsApi.remove(id),
    onSuccess: () => {
      setConfirmingId(null);
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(describeError(caught, 'Could not delete that achievement.')),
  });

  const startEdit = (achievement: { _id: string; title: string; category: AchievementCategory }) => {
    setEditingId(achievement._id);
    setTitle(achievement.title);
    setCategory(achievement.category);
    setError(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const accept = useMutation({
    mutationFn: (ruleKey: string) => achievementsApi.acceptSuggestion(ruleKey),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(describeError(caught, 'That milestone no longer holds.')),
  });

  const setVisibility = useMutation({
    mutationFn: (input: { id: string; visibility: Visibility }) =>
      achievementsApi.setVisibility(input.id, input.visibility),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(describeError(caught, 'Could not change visibility.')),
  });

  const rows = achievements.data?.data ?? [];
  const pending = suggestions.data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Achievements"
        description="What you earned, with the day it happened. Suggestions are computed from your records and stored only when you accept one."
      />

      {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}

      {suggestions.isError ? (
        <ErrorState
          message={
            suggestions.error instanceof ApiRequestError
              ? suggestions.error.message
              : 'Could not compute suggestions.'
          }
          onRetry={() => void suggestions.refetch()}
        />
      ) : null}

      <Card className="mb-4">
        <div className="mb-3 flex items-center gap-2">
          <Sparkle className="h-4 w-4 text-muted" />
          <h2 className="text-prose font-medium">Earned but not recorded</h2>
          <Badge>{pending.length}</Badge>
        </div>
        {suggestions.isLoading ? (
          <div className="flex items-center gap-2 text-prose text-muted">
            <Spinner /> Reading your records…
          </div>
        ) : pending.length === 0 ? (
          <p className="text-data text-muted">
            Nothing outstanding. A suggestion appears when the records behind it actually exist.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {pending.map((suggestion) => (
              <li key={suggestion.ruleKey} className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate text-prose">{suggestion.title}</span>
                  <span className="text-data text-muted">{suggestion.reason}</span>
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={accept.isPending}
                  onClick={() => accept.mutate(suggestion.ruleKey)}
                >
                  Record it
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {achievements.isError ? (
        <ErrorState
          message={
            achievements.error instanceof ApiRequestError
              ? achievements.error.message
              : 'Could not load achievements.'
          }
          onRetry={() => void achievements.refetch()}
        />
      ) : null}

      {achievements.isLoading ? (
        <div className="flex items-center gap-2 text-prose text-muted">
          <Spinner /> Loading achievements…
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Nothing recorded yet"
          body="Accept one of the suggestions above, or write one down below."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((achievement) => (
            <li key={achievement._id}>
              <Card className="flex flex-wrap items-center gap-3">
                <Award className="h-4 w-4 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-prose text-ink">{achievement.title}</span>
                    <Badge>{achievement.category}</Badge>
                    {achievement.featured ? <Badge tone="accent">featured</Badge> : null}
                  </div>
                  <p className="tabular mt-1 text-data text-muted">{formatDay(achievement.dayKey)}</p>
                </div>
                <VisibilitySelect
                  value={achievement.visibility}
                  label={'Visibility for ' + achievement.title}
                  disabled={setVisibility.isPending}
                  onChange={(visibility) => setVisibility.mutate({ id: achievement._id, visibility })}
                />
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => startEdit(achievement)}
                  aria-label={'Edit ' + achievement.title}
                  title="Edit this achievement"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => setConfirmingId(achievement._id)}
                  aria-label={'Delete ' + achievement.title}
                  title="Delete permanently"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
                {confirmingId === achievement._id ? (
                  <div className="w-full">
                    <ConfirmDelete
                      what={achievement.title}
                      detail="It disappears from every screen, including any public profile it was shared on."
                      pending={remove.isPending}
                      onConfirm={() => remove.mutate(achievement._id)}
                      onCancel={() => setConfirmingId(null)}
                    />
                  </div>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}

      <div ref={formRef}>
      <Card className={editingId ? 'mt-6 border-accent/60' : 'mt-6'}>
        <h2 className="text-prose font-medium">{editingId ? 'Edit achievement' : 'Record one by hand'}</h2>
        <form
          className="mt-3 grid grid-cols-1 form-row gap-3 sm:grid-cols-[minmax(0,1.6fr)_10rem_10rem_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            if (title.trim()) create.mutate();
          }}
        >
          <Field label="What happened">
            <Input
              value={title}
              maxLength={200}
              placeholder="Title of the achievement"
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>
          <Field label="Day" hint="Defaults to today">
            <DateInput value={day} onChange={(event) => setDay(event.target.value)} />
          </Field>
          <Field label="Category">
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as AchievementCategory)}
              className={selectClass + ' h-9 w-full text-prose'}
            >
              {CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Field>
          <div className="form-actions flex items-center gap-2 justify-self-start">
            <Button type="submit" loading={create.isPending || update.isPending} disabled={!title.trim()}>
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
        <p className="mt-2 text-data text-muted">
          The same title on the same day is refused, so a double submit cannot create two.
        </p>
      </Card>
      </div>
    </div>
  );
}
