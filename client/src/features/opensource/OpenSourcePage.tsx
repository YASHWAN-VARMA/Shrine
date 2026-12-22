import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GitPullRequest, Pencil, Plus, Trash2, X } from 'lucide-react';
import { openSourceApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { Contribution, Visibility } from '@/api/types';
import { useToday } from '@/hooks/useToday';
import { count, formatDay, shiftDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { ProgrammesPanel } from './ProgrammesPanel';
import { Badge, Button, Card, ConfirmDelete, DateInput, EmptyState, ErrorState, Field, Input, Metric, selectClass, Spinner, VisibilitySelect } from '@/components/ui';
import { describeError } from '@/lib/formErrors';

const KINDS = ['issue-explored', 'issue-worked', 'pr-opened', 'pr-merged', 'mentor-interaction', 'other'] as const;
const WINDOW_DAYS = 180;

const kindTone = (kind: string) => (kind === 'pr-merged' ? ('accent' as const) : ('neutral' as const));

export function OpenSourcePage() {
  const queryClient = useQueryClient();
  const { dayKey: todayKey } = useToday();
  const [title, setTitle] = useState('');
  const [organisationId, setOrganisationId] = useState('');
  const [kind, setKind] = useState<(typeof KINDS)[number]>('pr-opened');
  const [day, setDay] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const from = todayKey ? shiftDay(todayKey, -(WINDOW_DAYS - 1)) : null;

  const stats = useQuery({
    queryKey: ['os-stats', from, todayKey],
    queryFn: () => openSourceApi.stats(from as string, todayKey as string),
    enabled: Boolean(from && todayKey),
  });

  const contributions = useQuery({
    queryKey: ['os-contributions', from, todayKey],
    queryFn: () => openSourceApi.contributions(from as string, todayKey as string, 15),
    enabled: Boolean(from && todayKey),
  });

  const programmes = useQuery({ queryKey: ['os-programmes'], queryFn: () => openSourceApi.programmes() });
  const organisations = useQuery({ queryKey: ['os-organisations'], queryFn: () => openSourceApi.organisations() });

  const setVisibility = useMutation({
    mutationFn: (input: { id: string; visibility: Visibility }) =>
      openSourceApi.setContributionVisibility(input.id, input.visibility),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(describeError(caught, 'Could not change visibility.')),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['os-stats'] });
    void queryClient.invalidateQueries({ queryKey: ['os-contributions'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  // One form for both jobs. A contribution keeps its organisation: the server's edit accepts
  // the title, kind, day and link.
  const clearForm = () => {
    setEditingId(null);
    setTitle('');
    setKind('pr-opened');
    setDay('');
  };

  const remove = useMutation({
    mutationFn: (id: string) => openSourceApi.removeContribution(id),
    onSuccess: () => {
      setConfirmingId(null);
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(describeError(caught, 'Could not delete that contribution.')),
  });

  const startEdit = (contribution: { _id: string; title: string; kind: string }) => {
    setEditingId(contribution._id);
    setTitle(contribution.title);
    setKind(contribution.kind as (typeof KINDS)[number]);
    setError(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const update = useMutation({
    mutationFn: () => openSourceApi.updateContribution(editingId as string, { title: title.trim(), kind }),
    onSuccess: () => {
      clearForm();
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(describeError(caught, 'Could not save that contribution.')),
  });

  const record = useMutation({
    mutationFn: () =>
      openSourceApi.recordContribution({
        organisationId: organisationId || ((organisations.data?.data ?? [])[0]?._id as string),
        kind,
        title: title.trim(),
        dayKey: day || (todayKey as string),
      }),
    onSuccess: () => {
      setTitle('');
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(describeError(caught, 'Could not record that contribution.')),
  });

  const orgs = organisations.data?.data ?? [];
  const data = stats.data;
  const rows: Contribution[] = contributions.data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Open source"
        description="Programme, organisation, contribution. Each contribution keeps the names it was written under, so a rename never rewrites history."
      />

      <ProgrammesPanel />

      {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}

      {stats.isError ? (
        <ErrorState
          message={describeError(stats.error, 'Could not load the stats.')}
          onRetry={() => void stats.refetch()}
        />
      ) : null}

      {stats.isLoading || !data ? (
        <div className="flex items-center gap-2 text-prose text-muted">
          <Spinner /> Counting contributions…
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-3">
            <Metric label="Contributions" value={String(data.totals.total)} detail={'last ' + WINDOW_DAYS + ' days'} />
            <Metric label="PRs merged" value={String(data.totals.merged)} />
            <Metric label="PRs opened" value={String(data.totals.opened)} />
          </div>

          <Card>
            <h2 className="mb-3 text-prose font-medium">Programmes</h2>
            {(programmes.data?.data ?? []).length === 0 ? (
              <EmptyState
                title="No programmes yet"
                body="A programme is the thing you are applying to, like GSoC. Organisations belong to one."
              />
            ) : (
              <ul className="flex flex-col gap-2">
                {(programmes.data?.data ?? []).map((programme) => (
                  <li key={programme._id} className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate text-prose">{programme.name}</span>
                      <span className="text-data text-muted">
                        {programme.cycle ? programme.cycle + ' · ' : ''}
                        {count(programme.organisationCount ?? 0, 'organisation')}
                      </span>
                    </span>
                    <Badge tone={programme.status === 'accepted' ? 'accent' : 'neutral'}>{programme.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <h2 className="mb-3 text-prose font-medium">By kind</h2>
              {data.byKind.length === 0 ? (
                <EmptyState title="Nothing recorded yet" body="Contributions are grouped by the kind you record." />
              ) : (
                <ul className="flex flex-col gap-1">
                  {data.byKind.map((row) => (
                    <li key={row.kind} className="flex items-center justify-between gap-3">
                      <Badge tone={kindTone(row.kind)}>{row.kind}</Badge>
                      <span className="tabular text-prose">{row.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <h2 className="mb-3 text-prose font-medium">By organisation</h2>
              {data.byOrganisation.length === 0 ? (
                <EmptyState title="No organisations yet" body="Add one under a programme to start counting." />
              ) : (
                <ul className="flex flex-col gap-1">
                  {data.byOrganisation.map((row) => (
                    <li key={row.organisation} className="flex items-center justify-between gap-3">
                      <span className="truncate text-prose">{row.organisation}</span>
                      <span className="tabular whitespace-nowrap text-data text-muted">
                        {count(row.count, 'contribution')} · {row.merged} merged
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card>
            <div className="mb-3 flex items-center gap-2">
              <GitPullRequest className="h-4 w-4 text-muted" />
              <h2 className="text-prose font-medium">Recent contributions</h2>
            </div>
            {rows.length === 0 ? (
              <EmptyState title="Nothing in this window" body="Each contribution appears with the day it happened." />
            ) : (
              <ul className="flex flex-col gap-2">
                {rows.map((contribution) => (
                  <li key={contribution._id} className="flex flex-col gap-2">
                    <span className="min-w-0">
                      <span className="block truncate text-prose">{contribution.title}</span>
                      <span className="text-data text-muted">
                        {contribution.organisationName} · {formatDay(contribution.dayKey)}
                        {contribution.mentorName ? ' · mentor ' + contribution.mentorName : ''}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <Badge tone={kindTone(contribution.kind)}>{contribution.kind}</Badge>
                      <VisibilitySelect
                        value={contribution.visibility}
                        label={'Visibility for ' + contribution.title}
                        disabled={setVisibility.isPending}
                        onChange={(visibility) => setVisibility.mutate({ id: contribution._id, visibility })}
                      />
                      <Button
                        variant="subtle"
                        size="sm"
                        onClick={() => startEdit(contribution)}
                        aria-label={'Edit ' + contribution.title}
                        title="Edit this contribution"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="subtle"
                        size="sm"
                        onClick={() => setConfirmingId(contribution._id)}
                        aria-label={'Delete ' + contribution.title}
                        title="Delete permanently"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </span>
                    {confirmingId === contribution._id ? (
                      <ConfirmDelete
                        what={contribution.title}
                        detail="It disappears from every screen and stops counting towards the totals."
                        pending={remove.isPending}
                        onConfirm={() => remove.mutate(contribution._id)}
                        onCancel={() => setConfirmingId(null)}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="text-prose font-medium">{editingId ? 'Edit contribution' : 'Record a contribution'}</h2>
            {orgs.length === 0 ? (
              <p className="mt-2 text-data text-muted">
                A contribution belongs to an organisation, and there is none yet. Add a programme and an
                organisation on this screen's API, or seed one, before recording.
              </p>
            ) : (
              <div ref={formRef}>
              <form
                className="mt-3 grid grid-cols-1 form-row gap-3 sm:grid-cols-[minmax(0,1.6fr)_10rem_10rem_auto]"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!title.trim()) return;
                  if (editingId) update.mutate();
                  else record.mutate();
                }}
              >
                <Field label="Title">
                  <Input
                    value={title}
                    maxLength={200}
                    placeholder="What the contribution was"
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </Field>
                <Field label="Organisation">
                  <select
                    value={organisationId || (orgs[0] ? orgs[0]._id : '')}
                    onChange={(event) => setOrganisationId(event.target.value)}
                    className={selectClass + ' h-9 w-full text-prose'}
                  >
                    {orgs.map((organisation) => (
                      <option key={organisation._id} value={organisation._id}>
                        {organisation.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Day" hint="Defaults to today">
                  <DateInput value={day} onChange={(event) => setDay(event.target.value)} />
                </Field>
                <Field label="Kind">
                  <select
                    value={kind}
                    onChange={(event) => setKind(event.target.value as (typeof KINDS)[number])}
                    className={selectClass + ' h-9 w-full text-prose'}
                  >
                    {KINDS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="form-actions flex items-center gap-2 justify-self-start">
                  <Button type="submit" loading={record.isPending || update.isPending} disabled={!title.trim()}>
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
          </Card>
        </div>
      )}
    </div>
  );
}
