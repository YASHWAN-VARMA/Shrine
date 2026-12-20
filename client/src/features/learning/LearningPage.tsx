import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GraduationCap, Plus } from 'lucide-react';
import { learningApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { LearningRecord, LearningStatus } from '@/api/types';
import { count, formatDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Spinner } from '@/components/ui';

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
  const [error, setError] = useState<string | null>(null);

  const learning = useQuery({
    queryKey: ['learning', statusFilter],
    queryFn: () => learningApi.list({ status: statusFilter || undefined }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['learning'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const create = useMutation({
    mutationFn: () =>
      learningApi.create({ topic: topic.trim(), status: 'queued', goal: goal.trim() ? goal.trim() : null }),
    onSuccess: () => {
      setTopic('');
      setGoal('');
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not create that topic.'),
  });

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
              <Card className="flex items-start gap-3">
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
                  className="h-8 rounded-control border border-line bg-surface px-2 text-data text-ink"
                  aria-label={'Status for ' + record.topic}
                >
                  {STATUSES.map((option) => (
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
        <h2 className="text-prose font-medium">Add a topic</h2>
        <form
          className="mt-3 grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_1.4fr_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            if (topic.trim()) create.mutate();
          }}
        >
          <Field label="Topic">
            <Input value={topic} maxLength={120} placeholder="Distributed systems" onChange={(event) => setTopic(event.target.value)} />
          </Field>
          <Field label="Goal">
            <Input value={goal} maxLength={1000} placeholder="Read the DDIA chapters and build a toy Raft" onChange={(event) => setGoal(event.target.value)} />
          </Field>
          <Button type="submit" loading={create.isPending} disabled={!topic.trim()} className="justify-self-start">
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </form>
        <p className="mt-2 text-data text-muted">The goal is what finishing looks like, in your own words.</p>
      </Card>
    </div>
  );
}
