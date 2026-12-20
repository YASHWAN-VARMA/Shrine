import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Plus, Sparkle } from 'lucide-react';
import { achievementsApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { AchievementCategory, Visibility } from '@/api/types';
import { useToday } from '@/hooks/useToday';
import { formatDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Spinner } from '@/components/ui';

const CATEGORIES: AchievementCategory[] = ['competitive', 'opensource', 'project', 'learning', 'skill', 'award', 'other'];
const VISIBILITIES: Visibility[] = ['private', 'unlisted', 'public'];

export function AchievementsPage() {
  const queryClient = useQueryClient();
  const { dayKey: todayKey } = useToday();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<AchievementCategory>('competitive');
  const [error, setError] = useState<string | null>(null);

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

  const create = useMutation({
    mutationFn: () =>
      achievementsApi.create({ title: title.trim(), category, dayKey: todayKey as string }),
    onSuccess: () => {
      setTitle('');
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not record that achievement.'),
  });

  const accept = useMutation({
    mutationFn: (ruleKey: string) => achievementsApi.acceptSuggestion(ruleKey),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'That milestone no longer holds.'),
  });

  const setVisibility = useMutation({
    mutationFn: (input: { id: string; visibility: Visibility }) =>
      achievementsApi.setVisibility(input.id, input.visibility),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not change visibility.'),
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
              <Card className="flex items-center gap-3">
                <Award className="h-4 w-4 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-prose text-ink">{achievement.title}</span>
                    <Badge>{achievement.category}</Badge>
                    {achievement.featured ? <Badge tone="accent">featured</Badge> : null}
                  </div>
                  <p className="tabular mt-1 text-data text-muted">{formatDay(achievement.dayKey)}</p>
                </div>
                <select
                  value={achievement.visibility}
                  onChange={(event) =>
                    setVisibility.mutate({
                      id: achievement._id,
                      visibility: event.target.value as Visibility,
                    })
                  }
                  className="h-8 rounded-control border border-line bg-surface px-2 text-data text-ink"
                  aria-label={'Visibility for ' + achievement.title}
                >
                  {VISIBILITIES.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Card className="mt-6">
        <h2 className="text-prose font-medium">Record one by hand</h2>
        <form
          className="mt-3 grid grid-cols-1 items-end gap-3 sm:grid-cols-[1.6fr_auto_auto]"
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
          <Field label="Category">
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as AchievementCategory)}
              className="h-9 rounded-control border border-line bg-surface px-2 text-prose text-ink"
            >
              {CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Field>
          <Button type="submit" loading={create.isPending} disabled={!title.trim()} className="justify-self-start">
            <Plus className="h-3.5 w-3.5" />
            Record
          </Button>
        </form>
        <p className="mt-2 text-data text-muted">
          The same title on the same day is refused, so a double submit cannot create two.
        </p>
      </Card>
    </div>
  );
}
