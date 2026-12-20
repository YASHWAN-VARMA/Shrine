import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Sparkles } from 'lucide-react';
import { skillsApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { Skill, SkillCategory, SkillStatus, Visibility } from '@/api/types';
import { count, formatDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Spinner, VisibilitySelect } from '@/components/ui';

const CATEGORIES: SkillCategory[] = [
  'language',
  'frontend',
  'backend',
  'database',
  'ai-ml',
  'cs-fundamentals',
  'tooling',
  'other',
];

// The order is the progression, so the status control reads as "how far along" rather
// than as an arbitrary list of labels.
const STATUSES: SkillStatus[] = ['interested', 'learning', 'practicing', 'familiar', 'proficient', 'advanced'];

function Proficiency({ value }: { value: number | null }) {
  return (
    <span className="flex items-center gap-1" title={value === null ? 'Not rated' : value + ' of 5'}>
      {[1, 2, 3, 4, 5].map((step) => (
        <span
          key={step}
          className={
            'h-1.5 w-3 rounded-full ' + (value !== null && value >= step ? 'bg-accent' : 'bg-raised')
          }
        />
      ))}
    </span>
  );
}

export function SkillsPage() {
  const queryClient = useQueryClient();
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<SkillCategory>('language');
  const [proficiency, setProficiency] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const skills = useQuery({
    queryKey: ['skills', categoryFilter, statusFilter],
    queryFn: () => skillsApi.list({ category: categoryFilter || undefined, status: statusFilter || undefined }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['skills'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const setVisibility = useMutation({
    mutationFn: (input: { id: string; visibility: Visibility }) =>
      skillsApi.setVisibility(input.id, input.visibility),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not change visibility.'),
  });

  const create = useMutation({
    mutationFn: () => skillsApi.create({ name: name.trim(), category, proficiency }),
    onSuccess: () => {
      setName('');
      setProficiency(0);
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not create that skill.'),
  });

  const changeStatus = useMutation({
    mutationFn: (input: { skill: Skill; status: SkillStatus }) =>
      skillsApi.changeStatus(input.skill._id, { status: input.status }),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not change that status.'),
  });

  const rows = skills.data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Skills"
        description="Status is append-only: moving a skill writes a new entry in its history instead of overwriting the old one."
        actions={
          <div className="flex gap-2">
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              className="h-8 rounded-control border border-line bg-surface px-2 text-data text-ink"
              aria-label="Filter by category"
            >
              <option value="">All categories</option>
              {CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="h-8 rounded-control border border-line bg-surface px-2 text-data text-ink"
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              {STATUSES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}

      {skills.isError ? (
        <ErrorState
          message={skills.error instanceof ApiRequestError ? skills.error.message : 'Could not load skills.'}
          onRetry={() => void skills.refetch()}
        />
      ) : null}

      {skills.isLoading ? (
        <div className="flex items-center gap-2 text-prose text-muted">
          <Spinner /> Loading skills…
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={categoryFilter || statusFilter ? 'Nothing matches that filter' : 'No skills yet'}
          body="A skill is a thing you are learning or can do, with its own progression history."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((skill) => (
            <li key={skill._id}>
              <Card className="flex items-center gap-3">
                <Sparkles className="h-4 w-4 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-prose text-ink">{skill.name}</span>
                    <Badge>{skill.category}</Badge>
                  </div>
                  <p className="tabular mt-1 text-data text-muted">
                    {skill.startedOn ? 'since ' + formatDay(skill.startedOn) : 'no start date'}
                    {skill.lastPracticedOn ? ' · last practised ' + formatDay(skill.lastPracticedOn) : ''}
                    {' · ' + count(skill.statusHistory.length, 'status change')}
                  </p>
                </div>
                <Proficiency value={skill.proficiency} />
                <select
                  value={skill.status}
                  onChange={(event) =>
                    changeStatus.mutate({ skill, status: event.target.value as SkillStatus })
                  }
                  className="h-8 rounded-control border border-line bg-surface px-2 text-data text-ink"
                  aria-label={'Status for ' + skill.name}
                >
                  {STATUSES.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                <VisibilitySelect
                  value={skill.visibility}
                  label={'Visibility for ' + skill.name}
                  disabled={setVisibility.isPending}
                  onChange={(visibility) => setVisibility.mutate({ id: skill._id, visibility })}
                />
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Card className="mt-6">
        <h2 className="text-prose font-medium">Add a skill</h2>
        <form
          className="mt-3 grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto_auto_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim()) create.mutate();
          }}
        >
          <Field label="Name">
            <Input value={name} maxLength={80} placeholder="Skill name" onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Category">
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as SkillCategory)}
              className="h-9 rounded-control border border-line bg-surface px-2 text-prose text-ink"
            >
              {CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Proficiency">
            <select
              value={proficiency}
              onChange={(event) => setProficiency(Number(event.target.value))}
              className="h-9 rounded-control border border-line bg-surface px-2 text-prose text-ink"
            >
              {[0, 1, 2, 3, 4, 5].map((option) => (
                <option key={option} value={option}>
                  {option === 0 ? 'not rated' : option + ' / 5'}
                </option>
              ))}
            </select>
          </Field>
          <Button type="submit" loading={create.isPending} disabled={!name.trim()} className="justify-self-start">
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </form>
        <p className="mt-2 text-data text-muted">Proficiency is a self-rating from 0 to 5, never derived from time spent.</p>
      </Card>
    </div>
  );
}
