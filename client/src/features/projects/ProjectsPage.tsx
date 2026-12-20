import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderGit2, Plus } from 'lucide-react';
import { projectsApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { Project, ProjectStatus, Visibility } from '@/api/types';
import { useToday } from '@/hooks/useToday';
import { count, formatDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Spinner, VisibilitySelect } from '@/components/ui';

const STATUSES: ProjectStatus[] = ['ongoing', 'completed', 'paused', 'abandoned', 'archived'];

const tone = (status: ProjectStatus) =>
  status === 'completed' ? ('accent' as const) : status === 'abandoned' ? ('danger' as const) : ('neutral' as const);

export function ProjectsPage() {
  const queryClient = useQueryClient();
  const { dayKey: todayKey } = useToday();
  const [statusFilter, setStatusFilter] = useState('');
  const [name, setName] = useState('');
  const [summary, setSummary] = useState('');
  const [technologies, setTechnologies] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const projects = useQuery({
    queryKey: ['projects', statusFilter],
    queryFn: () => projectsApi.list(statusFilter || undefined),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['projects'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const setVisibility = useMutation({
    mutationFn: (input: { id: string; visibility: Visibility }) =>
      projectsApi.setVisibility(input.id, input.visibility),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not change visibility.'),
  });

  const create = useMutation({
    mutationFn: () =>
      projectsApi.create({
        name: name.trim(),
        summary: summary.trim(),
        technologies: technologies
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean),
        repoUrl: repoUrl.trim() ? repoUrl.trim() : null,
        startedOn: todayKey ?? null,
      }),
    onSuccess: () => {
      setName('');
      setSummary('');
      setTechnologies('');
      setRepoUrl('');
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not create that project.'),
  });

  const changeStatus = useMutation({
    mutationFn: (input: { project: Project; status: ProjectStatus }) =>
      projectsApi.changeStatus(input.project._id, input.status),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not change that status.'),
  });

  const rows = projects.data?.data ?? [];

  return (
    <div>
      <PageHeader
        title="Projects"
        description="What you are building, with a status history rather than a single status field that overwrites itself."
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

      {projects.isError ? (
        <ErrorState
          message={projects.error instanceof ApiRequestError ? projects.error.message : 'Could not load projects.'}
          onRetry={() => void projects.refetch()}
        />
      ) : null}

      {projects.isLoading ? (
        <div className="flex items-center gap-2 text-prose text-muted">
          <Spinner /> Loading projects…
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={statusFilter ? 'Nothing in that status' : 'No projects yet'}
          body="A project keeps its own status history, technologies and dates."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((project) => (
            <li key={project._id}>
              <Card className="flex items-start gap-3">
                <FolderGit2 className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-prose text-ink">{project.name}</span>
                    <Badge tone={tone(project.status)}>{project.status}</Badge>
                    {project.technologies.slice(0, 4).map((technology) => (
                      <Badge key={technology}>{technology}</Badge>
                    ))}
                  </div>
                  <p className="mt-1 text-data text-muted">{project.summary}</p>
                  <p className="tabular mt-1 text-data text-muted">
                    {project.startedOn ? 'started ' + formatDay(project.startedOn) : 'no start date'}
                    {project.completedOn ? ' · finished ' + formatDay(project.completedOn) : ''}
                    {' · ' + count(project.statusHistory.length, 'status change')}
                  </p>
                </div>
                <select
                  value={project.status}
                  onChange={(event) =>
                    changeStatus.mutate({ project, status: event.target.value as ProjectStatus })
                  }
                  className="h-8 rounded-control border border-line bg-surface px-2 text-data text-ink"
                  aria-label={'Status for ' + project.name}
                >
                  {STATUSES.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                <VisibilitySelect
                  value={project.visibility}
                  label={'Visibility for ' + project.name}
                  disabled={setVisibility.isPending}
                  onChange={(visibility) => setVisibility.mutate({ id: project._id, visibility })}
                />
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Card className="mt-6">
        <h2 className="text-prose font-medium">Add a project</h2>
        <form
          className="mt-3 grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_1.4fr]"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim() && summary.trim()) create.mutate();
          }}
        >
          <Field label="Name">
            <Input value={name} maxLength={120} placeholder="Project name" onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Summary">
            <Input
              value={summary}
              maxLength={200}
              placeholder="One line on what it is"
              onChange={(event) => setSummary(event.target.value)}
            />
          </Field>
          <Field label="Technologies">
            <Input
              value={technologies}
              placeholder="Technologies, comma separated"
              onChange={(event) => setTechnologies(event.target.value)}
            />
          </Field>
          <Field label="Repository">
            <Input value={repoUrl} placeholder="https://github.com/..." onChange={(event) => setRepoUrl(event.target.value)} />
          </Field>
          <Button
            type="submit"
            loading={create.isPending}
            disabled={!name.trim() || !summary.trim()}
            className="justify-self-start"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </form>
        <p className="mt-2 text-data text-muted">
          Changing a status appends to the project's history; the previous status stays in the record.
        </p>
      </Card>
    </div>
  );
}
