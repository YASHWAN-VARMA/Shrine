import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { skillsApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { Skill, SkillCategory, SkillStatus, Visibility } from '@/api/types';
import { count, formatDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { Badge, Button, Card, ConfirmDelete, EmptyState, ErrorState, Field, Input, selectClass, Spinner, VisibilitySelect } from '@/components/ui';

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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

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

  // One form for both jobs. Editing keeps the skill's id and its status history; only the
  // name, category and self-rating are rewritten.
  const clearForm = () => {
    setEditingId(null);
    setName('');
    setCategory('language');
    setProficiency(0);
  };

  const create = useMutation({
    mutationFn: () => skillsApi.create({ name: name.trim(), category, proficiency }),
    onSuccess: () => {
      clearForm();
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not create that skill.'),
  });

  const update = useMutation({
    mutationFn: () => skillsApi.update(editingId as string, { name: name.trim(), category, proficiency }),
    onSuccess: () => {
      clearForm();
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not save that skill.'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => skillsApi.remove(id),
    onSuccess: () => {
      setConfirmingId(null);
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not delete that skill.'),
  });

  const startEdit = (skill: Skill) => {
    setEditingId(skill._id);
    setName(skill.name);
    setCategory(skill.category);
    setProficiency(skill.proficiency ?? 0);
    setError(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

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
              className={selectClass + ' h-8 text-data'}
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
              className={selectClass + ' h-8 text-data'}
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
              <Card className="flex flex-wrap items-center gap-3">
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
                  className={selectClass + ' h-8 text-data'}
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
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => startEdit(skill)}
                  aria-label={'Edit ' + skill.name}
                  title="Edit this skill"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => setConfirmingId(skill._id)}
                  aria-label={'Delete ' + skill.name}
                  title="Delete permanently"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
                {confirmingId === skill._id ? (
                  <div className="w-full">
                    <ConfirmDelete
                      what={skill.name}
                      detail="It disappears from every screen, with its proficiency and its status history."
                      pending={remove.isPending}
                      onConfirm={() => remove.mutate(skill._id)}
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
        <h2 className="text-prose font-medium">{editingId ? 'Edit skill' : 'Add a skill'}</h2>
        <form
          className="mt-3 grid grid-cols-1 form-row gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_10rem_auto]"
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
              className={selectClass + ' h-9 w-full text-prose'}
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
              className={selectClass + ' h-9 w-full text-prose'}
            >
              {[0, 1, 2, 3, 4, 5].map((option) => (
                <option key={option} value={option}>
                  {option === 0 ? 'not rated' : option + ' / 5'}
                </option>
              ))}
            </select>
          </Field>
          <div className="form-actions flex items-center gap-2 justify-self-start">
            <Button type="submit" loading={create.isPending || update.isPending} disabled={!name.trim()}>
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
        <p className="mt-2 text-data text-muted">Proficiency is a self-rating from 0 to 5, never derived from time spent.</p>
      </Card>
      </div>
    </div>
  );
}
