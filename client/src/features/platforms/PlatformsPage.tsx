import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Boxes, Plus } from 'lucide-react';
import { platformsApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { Platform } from '@/api/types';
import { formatDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Spinner } from '@/components/ui';

const KINDS = ['competitive', 'developer', 'opensource', 'learning', 'custom'] as const;
const MODULES = ['activity', 'cp', 'github', 'opensource'] as const;

export function PlatformsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<(typeof KINDS)[number]>('competitive');
  const [module, setModule] = useState<(typeof MODULES)[number]>('activity');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const platforms = useQuery({ queryKey: ['platforms'], queryFn: () => platformsApi.list(true) });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['platforms'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const create = useMutation({
    mutationFn: () =>
      platformsApi.create({
        name: name.trim(),
        kind,
        module,
        url: url.trim() ? url.trim() : null,
      }),
    onSuccess: () => {
      setName('');
      setUrl('');
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not create that platform.'),
  });

  const toggleArchive = useMutation({
    mutationFn: (platform: Platform) =>
      platform.archivedAt ? platformsApi.unarchive(platform._id) : platformsApi.archive(platform._id),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not change that platform.'),
  });

  const rows = platforms.data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Platforms"
        description="A registry, not a second copy of your data. A platform's module says which typed records own its activity."
      />

      {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}

      {platforms.isError ? (
        <ErrorState
          message={platforms.error instanceof ApiRequestError ? platforms.error.message : 'Could not load platforms.'}
          onRetry={() => void platforms.refetch()}
        />
      ) : null}

      {platforms.isLoading ? (
        <div className="flex items-center gap-2 text-prose text-muted">
          <Spinner /> Loading platforms…
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No platforms yet"
          body="Add LeetCode, CodeChef, GitHub or anything else you record against, below."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((platform) => (
            <li key={platform._id}>
              <Card className="flex items-start gap-3">
                <Boxes className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-prose text-ink">{platform.name}</span>
                    <Badge>{platform.kind}</Badge>
                    <Badge tone="accent">{platform.module}</Badge>
                    {platform.archivedAt ? <Badge tone="danger">archived</Badge> : null}
                  </div>
                  <p className="tabular mt-1 text-data text-muted">
                    {platform.activityCount}{' '}
                    {platform.activityCount === 1 ? 'activity entry' : 'activity entries'}
                    {platform.lastActivityOn ? ' · last on ' + formatDay(platform.lastActivityOn) : ''}
                    {platform.activityTypes.length
                      ? ' · fields: ' + platform.activityTypes.filter((type) => !type.retiredAt).map((type) => type.label).join(', ')
                      : ' · no custom fields'}
                  </p>
                </div>
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => toggleArchive.mutate(platform)}
                  title={platform.archivedAt ? 'Bring back' : 'Archive, keeping its records'}
                >
                  {platform.archivedAt ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Card className="mt-6">
        <h2 className="text-prose font-medium">Add a platform</h2>
        <form
          className="mt-3 grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto_auto_auto_1.2fr_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim().length >= 2) create.mutate();
          }}
        >
          <Field label="Name">
            <Input value={name} maxLength={80} placeholder="Name" onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Kind">
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value as (typeof KINDS)[number])}
              className="h-9 rounded-control border border-line bg-surface px-2 text-prose text-ink"
            >
              {KINDS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Module">
            <select
              value={module}
              onChange={(event) => setModule(event.target.value as (typeof MODULES)[number])}
              className="h-9 rounded-control border border-line bg-surface px-2 text-prose text-ink"
            >
              {MODULES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Field>
          <Field label="URL">
            <Input value={url} placeholder="https://" onChange={(event) => setUrl(event.target.value)} />
          </Field>
          <Button
            type="submit"
            loading={create.isPending}
            disabled={name.trim().length < 2}
            className="justify-self-start"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </form>
        <p className="mt-2 text-data text-muted">
          Archiving hides a platform from daily entry and keeps every record it already has. Nothing is
          deleted.
        </p>
      </Card>
    </div>
  );
}
