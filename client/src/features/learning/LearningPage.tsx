import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GraduationCap, Pencil, Plus, Trash2, X } from 'lucide-react';
import { learningApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { LearningRecord, LearningStatus } from '@/api/types';
import { count, formatDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { Badge, Button, Card, ConfirmDelete, EmptyState, ErrorState, Field, Input, selectClass, Spinner } from '@/components/ui';

const STATUSES: LearningStatus[] = ['queued', 'learning', 'paused', 'completed', 'dropped'];

const statusTone = (status: LearningStatus) => {
  if (status === 'learning') return 'accent' as const;
  if (status === 'completed') return 'accent' as const;
  if (status === 'dropped') return 'danger' as const;
  return 'neutral' as const;
};

export function LearningPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [topic, setTopic] = useState('');
  const [goal, setGoal] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const learning = useQuery({
    queryKey: ['learning', statusFilter],
    queryFn: () => learningApi.list({ status: statusFilter || undefined }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['learning'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  // One form for both jobs. Status has its own control in the row because it appends to the
  // topic's history; this form only rewrites the topic and its goal.
  const clearForm = () => {
    setEditingId(null);
    setTopic('');
    setGoal('');
  };

  const create = useMutation({
    mutationFn: () =>
      learningApi.create({ topic: topic.trim(), status: 'queued', goal: goal.trim() ? goal.trim() : null }),
    onSuccess: () => {
      clearForm();
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not create that topic.'),
  });

  const update = useMutation({
    mutationFn: () =>
      learningApi.update(editingId as string, { topic: topic.trim(), goal: goal.trim() ? goal.trim() : null }),
    onSuccess: () => {
      clearForm();
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not save that topic.'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => learningApi.remove(id),
    onSuccess: () => {
      setConfirmingId(null);
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not delete that topic.'),
  });

  const startEdit = (record: LearningRecord) => {
    setEditingId(record._id);
    setTopic(record.topic);
    setGoal(record.goal ?? '');
    setError(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const changeStatus = useMutation({
    mutationFn: (input: { record: LearningRecord; status: LearningStatus }) =>
      learningApi.changeStatus(input.record._id, { status: input.status }),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not change that status.'),
  });

  const rows = learning.data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Learning"
        description="What you are studying, with milestones and a status history. A status change is recorded, not overwritten."
        actions={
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
        }
      />

      {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}

      {learning.isError ? (
        <ErrorState
          message={learning.error instanceof ApiRequestError ? learning.error.message : 'Could not load learning.'}
          onRetry={() => void learning.refetch()}
        />
      ) : null}

      {learning.isLoading ? (
        <div className="flex items-center gap-2 text-prose text-muted">
          <Spinner /> Loading topics…
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={statusFilter ? 'Nothing in that status' : 'No topics yet'}
          body="Add what you are learning below; milestones and status changes accumulate on the topic."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((record) => (
            <li key={record._id}>
              <Card className="flex flex-wrap items-start gap-3">
                <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-prose text-ink">{record.topic}</span>
                    <Badge tone={statusTone(record.status)}>{record.status}</Badge>
                    {record.tags.map((tag) => (
                      <Badge key={tag}>{tag}</Badge>
                    ))}
                  </div>
                  {record.goal ? <p className="mt-1 text-data text-muted">{record.goal}</p> : null}
                  <p className="tabular mt-1 text-data text-muted">
                    {record.startedOn ? 'started ' + formatDay(record.startedOn) : 'no start date'}
                    {' · ' + count(record.milestones.length, 'milestone')}
                    {' · ' + count(record.statusHistory.length, 'status change')}
                  </p>
                </div>
                <select
                  value={record.status}
                  onChange={(event) =>
                    changeStatus.mutate({ record, status: event.target.value as LearningStatus })
                  }
                  className={selectClass + ' h-8 text-data'}
                  aria-label={'Status for ' + record.topic}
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
                  onClick={() => startEdit(record)}
                  aria-label={'Edit ' + record.topic}
                  title="Edit this topic"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => setConfirmingId(record._id)}
                  aria-label={'Delete ' + record.topic}
                  title="Delete permanently"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
                {confirmingId === record._id ? (
                  <div className="w-full">
                    <ConfirmDelete
                      what={record.topic}
                      detail="It disappears from every screen, with its milestones and its status history."
                      pending={remove.isPending}
                      onConfirm={() => remove.mutate(record._id)}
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
        <h2 className="text-prose font-medium">{editingId ? 'Edit topic' : 'Add a topic'}</h2>
        <form
          className="mt-3 grid grid-cols-1 form-row gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            if (topic.trim()) create.mutate();
          }}
        >
          <Field label="Topic">
            <Input value={topic} maxLength={120} placeholder="What are you learning?" onChange={(event) => setTopic(event.target.value)} />
          </Field>
          <Field label="Goal">
            <Input value={goal} maxLength={1000} placeholder="What finishing looks like" onChange={(event) => setGoal(event.target.value)} />
          </Field>
          <div className="form-actions flex items-center gap-2 justify-self-start">
            <Button type="submit" loading={create.isPending || update.isPending} disabled={!topic.trim()}>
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
        <p className="mt-2 text-data text-muted">The goal is what finishing looks like, in your own words.</p>
      </Card>
      </div>
    </div>
  );
}
