import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Plus, Trash2, X } from 'lucide-react';
import { journalApi } from '@/api/endpoints';
import type { JournalWriteBody } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import { useToday } from '@/hooks/useToday';
import { formatClock, relativeDayLabel, shiftDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { Badge, Button, Card, ConfirmDelete, EmptyState, ErrorState, Field, Input, Spinner, Textarea } from '@/components/ui';

interface Draft {
  title: string;
  description: string;
  highlights: string[];
  challenges: string[];
  notes: string;
  mood: number | null;
  energy: number | null;
  tags: string;
}

const EMPTY: Draft = {
  title: '',
  description: '',
  highlights: [],
  challenges: [],
  notes: '',
  mood: null,
  energy: null,
  tags: '',
};

function draftFrom(log: { title: string | null; description: string | null; highlights: string[]; challenges: string[]; notes: string | null; mood: number | null; energy: number | null; tags: string[] }): Draft {
  return {
    title: log.title ?? '',
    description: log.description ?? '',
    highlights: log.highlights ?? [],
    challenges: log.challenges ?? [],
    notes: log.notes ?? '',
    mood: log.mood,
    energy: log.energy,
    tags: (log.tags ?? []).join(', '),
  };
}

function toBody(draft: Draft): JournalWriteBody {
  return {
    title: draft.title.trim() ? draft.title.trim() : null,
    description: draft.description.trim() ? draft.description : null,
    highlights: draft.highlights,
    challenges: draft.challenges,
    notes: draft.notes.trim() ? draft.notes : null,
    mood: draft.mood,
    energy: draft.energy,
    tags: draft.tags
      .split(',')
      .map((tag) => tag.trim().toLowerCase())
      .filter(Boolean),
  };
}

function ScorePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (next: number | null) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-data uppercase tracking-wide text-muted">{label}</span>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((score) => (
          <button
            key={score}
            type="button"
            onClick={() => onChange(value === score ? null : score)}
            className={
              'tabular h-8 w-8 rounded-control border text-data transition ' +
              (value === score
                ? 'border-accent bg-accent text-on-accent'
                : 'border-line text-muted hover:border-accent/40 hover:text-ink')
            }
            aria-pressed={value === score}
          >
            {score}
          </button>
        ))}
      </div>
    </div>
  );
}

export function JournalPage() {
  const queryClient = useQueryClient();
  const { dayKey: todayKey, isLoading: todayLoading } = useToday();
  const [day, setDay] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [highlightDraft, setHighlightDraft] = useState('');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (todayKey && !day) setDay(todayKey);
  }, [todayKey, day]);

  const journal = useQuery({
    queryKey: ['journal', day],
    queryFn: () => journalApi.getDay(day as string),
    enabled: Boolean(day),
  });

  // The saved log is the baseline: the form is seeded from it once per day, and "unsaved
  // changes" is a comparison against the same shape that would be sent.
  const savedDraft = useMemo<Draft | null>(() => {
    if (!journal.data) return null;
    return journal.data.log ? draftFrom(journal.data.log) : EMPTY;
  }, [journal.data]);

  useEffect(() => {
    if (savedDraft) setDraft(savedDraft);
    setSavedAt(null);
    setError(null);
  }, [savedDraft]);

  const dirty = useMemo(() => {
    if (!savedDraft) return false;
    return JSON.stringify(toBody(draft)) !== JSON.stringify(toBody(savedDraft));
  }, [draft, savedDraft]);

  // Deleting a day removes the entry for that date; the other days are untouched.
  const removeDay = useMutation({
    mutationFn: () => journalApi.removeDay(day as string),
    onSuccess: () => {
      setConfirmingDelete(false);
      setDraft(EMPTY);
      setSavedAt(null);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['journal', day] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (caught) => {
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not delete this day.');
    },
  });

  const save = useMutation({
    mutationFn: () => journalApi.saveDay(day as string, toBody(draft)),
    onSuccess: (log) => {
      setSavedAt(log.updatedAt);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['journal', day] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (caught) => {
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not save this day.');
    },
  });

  function addHighlight() {
    const value = highlightDraft.trim();
    if (!value) return;
    setDraft((current) => ({ ...current, highlights: [...current.highlights, value] }));
    setHighlightDraft('');
  }

  if (todayLoading || !day) {
    return (
      <div className="flex items-center gap-2 text-prose text-muted">
        <Spinner /> Loading your day…
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Daily journal"
        description="One entry per day. Saving twice writes the same entry, not a second one."
        actions={
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => setDay(shiftDay(day, -1))} aria-label="Previous day">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDay(todayKey ?? day)}>
              Today
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDay(shiftDay(day, 1))}
              disabled={Boolean(todayKey && day >= todayKey)}
              aria-label="Next day"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-prose text-ink">{relativeDayLabel(day, todayKey ?? day)}</span>
        <Badge>{day}</Badge>
        {dirty ? <Badge tone="accent">Unsaved changes</Badge> : null}
        {!dirty && savedAt ? <Badge>Saved {formatClock(savedAt)}</Badge> : null}
        {journal.data && !journal.data.exists ? <Badge>New entry</Badge> : null}
        {journal.data?.exists ? (
          <Button
            variant="subtle"
            size="sm"
            onClick={() => setConfirmingDelete(true)}
            aria-label={'Delete the entry for ' + day}
            title="Delete this day's entry"
            className="ml-auto"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete this day
          </Button>
        ) : null}
      </div>

      {confirmingDelete ? (
        <div className="mb-4">
          <ConfirmDelete
            what={'the entry for ' + day}
            detail="It disappears from the journal and from the dashboard counts for that date. Other days are untouched."
            pending={removeDay.isPending}
            onConfirm={() => removeDay.mutate()}
            onCancel={() => setConfirmingDelete(false)}
          />
        </div>
      ) : null}

      {journal.isError ? (
        <ErrorState
          message={journal.error instanceof ApiRequestError ? journal.error.message : 'Could not load this day.'}
          onRetry={() => void journal.refetch()}
        />
      ) : null}

      {journal.isLoading ? (
        <div className="flex items-center gap-2 text-prose text-muted">
          <Spinner /> Loading the entry…
        </div>
      ) : journal.data ? (
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-4">
            <Field label="Title">
              <Input
                value={draft.title}
                maxLength={120}
                placeholder="What was this day about?"
                onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
              />
            </Field>

            <Field label="How it went" hint="The long form. Nothing is summarised for you.">
              <Textarea
                rows={5}
                value={draft.description}
                onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
              />
            </Field>

            <div className="flex flex-wrap gap-6">
              <ScorePicker
                label="Mood"
                value={draft.mood}
                onChange={(mood) => setDraft((current) => ({ ...current, mood }))}
              />
              <ScorePicker
                label="Energy"
                value={draft.energy}
                onChange={(energy) => setDraft((current) => ({ ...current, energy }))}
              />
            </div>

            <Field label="Tags" hint="Comma separated, lowercased when saved.">
              <Input
                value={draft.tags}
                placeholder="build, study, rest"
                onChange={(event) => setDraft((current) => ({ ...current, tags: event.target.value }))}
              />
            </Field>
          </Card>

          <Card className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-prose font-medium">Highlights</h2>
              <span className="tabular text-data text-muted">{draft.highlights.length}</span>
            </div>

            {draft.highlights.length === 0 ? (
              <EmptyState title="No highlights yet" body="Small, concrete things. One line each." />
            ) : (
              <ul className="flex flex-col gap-1">
                {draft.highlights.map((highlight, index) => (
                  <li
                    key={highlight + index}
                    className="flex items-center justify-between gap-2 rounded-control border border-line px-3 py-1.5"
                  >
                    <span className="text-prose">{highlight}</span>
                    <button
                      type="button"
                      className="text-muted hover:text-danger"
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          highlights: current.highlights.filter((_, position) => position !== index),
                        }))
                      }
                      aria-label={'Remove ' + highlight}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex gap-2">
              <Input
                value={highlightDraft}
                maxLength={280}
                placeholder="One thing that went right"
                onChange={(event) => setHighlightDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addHighlight();
                  }
                }}
              />
              <Button variant="ghost" size="sm" onClick={addHighlight}>
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>
          </Card>

          <Card className="flex flex-col gap-3">
            <h2 className="text-prose font-medium">Private notes</h2>
            <Textarea
              rows={3}
              value={draft.notes}
              placeholder="Anything that stays in here."
              onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))}
            />
          </Card>

          {error ? <ErrorState message={error} /> : null}

          <div className="flex items-center gap-3">
            <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!dirty}>
              Save the day
            </Button>
            <span className="text-data text-muted">
              {dirty ? 'Saving writes this day once, no matter how often you press it.' : 'Everything here is saved.'}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
