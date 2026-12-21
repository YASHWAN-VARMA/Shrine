import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Boxes, Pencil, Plus, Trash2, X } from 'lucide-react';
import { platformsApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { Platform } from '@/api/types';
import { formatDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { Badge, Button, Card, ConfirmDelete, EmptyState, ErrorState, Field, Input, selectClass, Spinner } from '@/components/ui';

const KINDS = ['competitive', 'developer', 'opensource', 'learning', 'custom'] as const;
const MODULES = ['activity', 'cp', 'github', 'opensource'] as const;

export function PlatformsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<(typeof KINDS)[number]>('competitive');
  const [module, setModule] = useState<(typeof MODULES)[number]>('activity');
  const [url, setUrl] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const platforms = useQuery({ queryKey: ['platforms'], queryFn: () => platformsApi.list(true) });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['platforms'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const clearForm = () => {
    setEditingId(null);
    setName('');
    setKind('competitive');
    setModule('activity');
    setUrl('');
  };

  // One form for both jobs: creating fills it empty, editing fills it from the row. The
  // platform keeps its id, its records and its archive state either way.
  const create = useMutation({
    mutationFn: () =>
      platformsApi.create({
        name: name.trim(),
        kind,
        module,
        url: url.trim() ? url.trim() : null,
      }),
    onSuccess: () => {
      clearForm();
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not create that platform.'),
  });

  const update = useMutation({
    mutationFn: () =>
      platformsApi.update(editingId as string, {
        name: name.trim(),
        kind,
        module,
        url: url.trim() ? url.trim() : null,
      }),
    onSuccess: () => {
      clearForm();
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not save that platform.'),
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

  const startEdit = (platform: Platform) => {
    setEditingId(platform._id);
    setName(platform.name);
    setKind(platform.kind as (typeof KINDS)[number]);
    setModule(platform.module as (typeof MODULES)[number]);
    setUrl(platform.url ?? '');
    setError(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const saving = create.isPending || update.isPending;
  const remove = useMutation({
    mutationFn: (id: string) => platformsApi.remove(id),
    onSuccess: () => {
      setConfirmingId(null);
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not delete that platform.'),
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
              <Card className={editingId === platform._id ? 'flex flex-wrap items-start gap-3 border-accent/60' : 'flex flex-wrap items-start gap-3'}>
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
                  onClick={() => startEdit(platform)}
                  aria-label={'Edit ' + platform.name}
                  title="Edit this platform"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => toggleArchive.mutate(platform)}
                  aria-label={platform.archivedAt ? 'Bring back ' + platform.name : 'Archive ' + platform.name}
                  title={platform.archivedAt ? 'Bring back' : 'Archive, keeping its records'}
                >
                  {platform.archivedAt ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                </Button>
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => setConfirmingId(platform._id)}
                  aria-label={'Delete ' + platform.name}
                  title="Delete permanently"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
                {confirmingId === platform._id ? (
                  <div className="w-full">
                    <ConfirmDelete
                      what={platform.name}
                      detail="It disappears from every screen. Its activity records are never deleted with it: if it still owns any, the delete is refused and archiving is the way to keep them."
                      pending={remove.isPending}
                      onConfirm={() => remove.mutate(platform._id)}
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
        <Card className="mt-6">
          <h2 className="text-prose font-medium">{editingId ? 'Edit platform' : 'Add a platform'}</h2>
          <form
            className="mt-3 grid grid-cols-1 form-row gap-3 sm:grid-cols-[minmax(0,1fr)_9.5rem_9.5rem_minmax(0,1.2fr)_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim().length < 2) return;
              if (editingId) update.mutate();
              else create.mutate();
            }}
          >
            <Field label="Name">
              <Input value={name} maxLength={80} placeholder="Name" onChange={(event) => setName(event.target.value)} />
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
            <Field label="Module">
              <select
                value={module}
                onChange={(event) => setModule(event.target.value as (typeof MODULES)[number])}
                className={selectClass + ' h-9 w-full text-prose'}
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
            <div className="form-actions flex items-center gap-2 justify-self-start">
              <Button type="submit" loading={saving} disabled={name.trim().length < 2}>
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
            Archiving hides a platform from daily entry and keeps every record it already has. Nothing is
            deleted.
          </p>
        </Card>
      </div>
    </div>
  );
}
