import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { openSourceApi } from '@/api/endpoints';
import type { OrganisationWriteBody, ProgrammeWriteBody } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import type { Organisation, Programme } from '@/api/types';
import { formatDay } from '@/lib/dates';
import {
  Badge,
  Button,
  Card,
  ConfirmDelete,
  EmptyState,
  ErrorState,
  Field,
  DateInput,
  Input,
  Textarea,
  selectClass,
} from '@/components/ui';
import { describeError, fieldMessage } from '@/lib/formErrors';

// The pipeline, in the order an application actually moves. The same list drives the
// inline control in each organisation row and the status field in the form.
const PROGRAMME_STATUSES = ['exploring', 'preparing', 'applied', 'selected', 'rejected', 'withdrawn'];
const ORG_STATUSES = ['exploring', 'engaged', 'applied', 'shortlisted', 'selected', 'rejected', 'not-applying'];

const statusTone = (status: string) => {
  if (status === 'selected') return 'accent' as const;
  if (status === 'rejected' || status === 'withdrawn') return 'danger' as const;
  if (status === 'applied' || status === 'shortlisted' || status === 'engaged') return 'accent' as const;
  return 'neutral' as const;
};

interface ProgrammeDraft {
  name: string;
  cycle: string;
  url: string;
  status: string;
  opens: string;
  closes: string;
}

interface OrgDraft {
  programmeId: string;
  name: string;
  status: string;
  appliedOn: string;
  resultOn: string;
  githubOrgUrl: string;
  technologies: string;
  docs: string;
  mentorName: string;
  mentorHandle: string;
  notes: string;
}

const EMPTY_PROGRAMME: ProgrammeDraft = {
  name: '',
  cycle: '',
  url: '',
  status: 'exploring',
  opens: '',
  closes: '',
};

const emptyOrg = (programmeId: string): OrgDraft => ({
  programmeId,
  name: '',
  status: 'exploring',
  appliedOn: '',
  resultOn: '',
  githubOrgUrl: '',
  technologies: '',
  docs: '',
  mentorName: '',
  mentorHandle: '',
  notes: '',
});

const list = (value: string) =>
  value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

const orNull = (value: string) => (value.trim() ? value.trim() : null);

export function ProgrammesPanel() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<unknown>(null);

  const [programmeDraft, setProgrammeDraft] = useState<ProgrammeDraft>(EMPTY_PROGRAMME);
  const [editingProgrammeId, setEditingProgrammeId] = useState<string | null>(null);
  const programmeFormRef = useRef<HTMLDivElement>(null);

  const [orgDraft, setOrgDraft] = useState<OrgDraft | null>(null);
  const [editingOrgId, setEditingOrgId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  const programmes = useQuery({ queryKey: ['os-programmes'], queryFn: openSourceApi.programmes });
  const organisations = useQuery({ queryKey: ['os-organisations'], queryFn: openSourceApi.organisations });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['os-programmes'] });
    void queryClient.invalidateQueries({ queryKey: ['os-organisations'] });
    void queryClient.invalidateQueries({ queryKey: ['os-stats'] });
    void queryClient.invalidateQueries({ queryKey: ['os-contributions'] });
  };

  const fail = (caught: unknown) => setError(caught);

  // ---- programmes ------------------------------------------------------------
  const clearProgrammeForm = () => {
    setEditingProgrammeId(null);
    setProgrammeDraft(EMPTY_PROGRAMME);
  };

  const createProgramme = useMutation({
    mutationFn: () =>
      openSourceApi.createProgramme({
        name: programmeDraft.name.trim(),
        cycle: orNull(programmeDraft.cycle),
        url: orNull(programmeDraft.url),
        status: programmeDraft.status,
        applicationOpensOn: orNull(programmeDraft.opens),
        applicationClosesOn: orNull(programmeDraft.closes),
      }),
    onSuccess: () => {
      clearProgrammeForm();
      setError(null);
      invalidate();
    },
    onError: (caught) => fail(caught),
  });

  const updateProgramme = useMutation({
    mutationFn: () =>
      openSourceApi.updateProgramme(editingProgrammeId as string, {
        name: programmeDraft.name.trim(),
        cycle: orNull(programmeDraft.cycle),
        url: orNull(programmeDraft.url),
        status: programmeDraft.status,
        applicationOpensOn: orNull(programmeDraft.opens),
        applicationClosesOn: orNull(programmeDraft.closes),
      }),
    onSuccess: () => {
      clearProgrammeForm();
      setError(null);
      invalidate();
    },
    onError: (caught) => fail(caught),
  });

  const removeProgramme = useMutation({
    mutationFn: (id: string) => openSourceApi.removeProgramme(id),
    onSuccess: () => {
      setConfirming(null);
      setError(null);
      invalidate();
    },
    onError: (caught) => fail(caught),
  });

  const startEditProgramme = (programme: Programme) => {
    setEditingProgrammeId(programme._id);
    setProgrammeDraft({
      name: programme.name,
      cycle: programme.cycle ?? '',
      url: programme.url ?? '',
      status: programme.status,
      opens: programme.applicationOpensOn ?? '',
      closes: programme.applicationClosesOn ?? '',
    });
    setError(null);
    programmeFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // ---- organisations ---------------------------------------------------------
  const clearOrgForm = () => {
    setEditingOrgId(null);
    setOrgDraft(null);
  };

  const orgBody = (draft: OrgDraft): OrganisationWriteBody => ({
    name: draft.name.trim(),
    status: draft.status,
    appliedOn: orNull(draft.appliedOn),
    resultOn: orNull(draft.resultOn),
    githubOrgUrl: orNull(draft.githubOrgUrl),
    technologies: list(draft.technologies),
    docsExplored: list(draft.docs),
    notes: orNull(draft.notes),
    mentorContacts: draft.mentorName.trim()
      ? [
          {
            name: draft.mentorName.trim(),
            handle: orNull(draft.mentorHandle),
            channel: null,
            note: null,
            contactedOn: null,
          },
        ]
      : undefined,
  });

  const createOrg = useMutation({
    mutationFn: () =>
      openSourceApi.createOrganisation({ ...orgBody(orgDraft as OrgDraft), programmeId: (orgDraft as OrgDraft).programmeId }),
    onSuccess: () => {
      clearOrgForm();
      setError(null);
      invalidate();
    },
    onError: (caught) => fail(caught),
  });

  const updateOrg = useMutation({
    mutationFn: () => openSourceApi.updateOrganisation(editingOrgId as string, orgBody(orgDraft as OrgDraft)),
    onSuccess: () => {
      clearOrgForm();
      setError(null);
      invalidate();
    },
    onError: (caught) => fail(caught),
  });

  // The pipeline move: one select in the row, no form to open.
  const moveOrg = useMutation({
    mutationFn: (input: { id: string; status: string }) =>
      openSourceApi.updateOrganisation(input.id, { status: input.status }),
    onSuccess: () => {
      setError(null);
      invalidate();
    },
    onError: (caught) => fail(caught),
  });

  const removeOrg = useMutation({
    mutationFn: (id: string) => openSourceApi.removeOrganisation(id),
    onSuccess: () => {
      setConfirming(null);
      setError(null);
      invalidate();
    },
    onError: (caught) => fail(caught),
  });

  const startEditOrg = (org: Organisation) => {
    setEditingOrgId(org._id);
    setOrgDraft({
      programmeId: org.programmeId,
      name: org.name,
      status: org.status,
      appliedOn: org.appliedOn ?? '',
      resultOn: org.resultOn ?? '',
      githubOrgUrl: org.githubOrgUrl ?? '',
      technologies: org.technologies.join(', '),
      docs: (org.docsExplored ?? []).join(', '),
      mentorName: '',
      mentorHandle: '',
      notes: org.notes ?? '',
    });
    setError(null);
  };

  const programmeRows = programmes.data?.data ?? [];
  const orgRows = organisations.data?.data ?? [];

  return (
    <Card className="mb-6">
      <h2 className="text-prose font-medium">Programmes and organisations</h2>
      <p className="mt-1 text-data text-muted">
        An organisation belongs to one programme, so its application status and dates are per programme. The
        same organisation under two programmes is two records, and that is what keeps an old rejection honest.
      </p>

      {error ? (
        <div className="mb-3 mt-3">
          <ErrorState message={describeError(error, 'Could not save that just now.')} />
        </div>
      ) : null}

      {programmes.isLoading ? null : programmeRows.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            title="No programmes yet"
            body="Add GSoC, LFX, OSPP or whichever programme you are working through, below."
          />
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {programmeRows.map((programme) => {
            const orgs = orgRows.filter((org) => org.programmeId === programme._id);
            return (
              <li key={programme._id} className="rounded-card border border-line bg-raised/40 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-prose font-medium text-ink">{programme.name}</span>
                  {programme.cycle ? <Badge>{programme.cycle}</Badge> : null}
                  <Badge tone={statusTone(programme.status)}>{programme.status}</Badge>
                  {programme.applicationOpensOn || programme.applicationClosesOn ? (
                    <span className="text-data text-muted">
                      {programme.applicationOpensOn ? 'opens ' + formatDay(programme.applicationOpensOn) : ''}
                      {programme.applicationClosesOn ? ' · closes ' + formatDay(programme.applicationClosesOn) : ''}
                    </span>
                  ) : null}
                  <span className="ml-auto flex items-center gap-1">
                    <Button
                      variant="subtle"
                      size="sm"
                      onClick={() => startEditProgramme(programme)}
                      aria-label={'Edit ' + programme.name}
                      title="Edit this programme"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="subtle"
                      size="sm"
                      onClick={() => setConfirming(programme._id)}
                      aria-label={'Delete ' + programme.name}
                      title="Delete this programme"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </span>
                </div>

                {confirming === programme._id ? (
                  <div className="mt-2">
                    <ConfirmDelete
                      what={programme.name}
                      detail={
                        orgs.length
                          ? 'It disappears from every screen. Its ' +
                            orgs.length +
                            ' organisation' +
                            (orgs.length === 1 ? '' : 's') +
                            ' stay, and keep their own status and dates.'
                          : 'It disappears from every screen.'
                      }
                      pending={removeProgramme.isPending}
                      onConfirm={() => removeProgramme.mutate(programme._id)}
                      onCancel={() => setConfirming(null)}
                    />
                  </div>
                ) : null}

                <ul className="mt-2 flex flex-col gap-1">
                  {orgs.length === 0 ? (
                    <li className="text-data text-muted">No organisations under this programme yet.</li>
                  ) : (
                    orgs.map((org) => (
                      <li key={org._id} className="flex flex-col gap-1 rounded-control border border-line/70 px-2 py-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-muted" />
                          <span className="text-prose text-ink">{org.name}</span>
                          <select
                            value={org.status}
                            onChange={(event) => moveOrg.mutate({ id: org._id, status: event.target.value })}
                            className={selectClass + ' h-8 text-data'}
                            aria-label={'Status for ' + org.name}
                          >
                            {ORG_STATUSES.map((option) => (
                              <option key={option} value={option}>
                                {option}
                              </option>
                            ))}
                          </select>
                          {org.appliedOn ? (
                            <span className="text-data text-muted">applied {formatDay(org.appliedOn)}</span>
                          ) : null}
                          {org.resultOn ? (
                            <span className="text-data text-muted">· result {formatDay(org.resultOn)}</span>
                          ) : null}
                          {org.technologies.slice(0, 4).map((technology) => (
                            <Badge key={technology}>{technology}</Badge>
                          ))}
                          <span className="ml-auto flex items-center gap-1">
                            <Button
                              variant="subtle"
                              size="sm"
                              onClick={() => startEditOrg(org)}
                              aria-label={'Edit ' + org.name}
                              title="Edit this organisation"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="subtle"
                              size="sm"
                              onClick={() => setConfirming(org._id)}
                              aria-label={'Delete ' + org.name}
                              title="Delete this organisation"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </span>
                        </div>
                        {org.mentorContacts.length ? (
                          <span className="text-data text-muted">
                            mentor: {org.mentorContacts.map((contact) => contact.name).join(', ')}
                          </span>
                        ) : null}
                        {org.notes ? <span className="text-data text-muted">{org.notes}</span> : null}
                        {confirming === org._id ? (
                          <ConfirmDelete
                            what={org.name}
                            detail="It disappears from every screen, with its status, dates and notes. Contributions recorded against it stay in the record."
                            pending={removeOrg.isPending}
                            onConfirm={() => removeOrg.mutate(org._id)}
                            onCancel={() => setConfirming(null)}
                          />
                        ) : null}
                      </li>
                    ))
                  )}
                </ul>

                <div className="mt-2">
                  {orgDraft && orgDraft.programmeId === programme._id ? (
                    <form
                      className="grid grid-cols-1 form-row gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_10rem_10rem_auto]"
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (!(orgDraft as OrgDraft).name.trim()) return;
                        if (editingOrgId) updateOrg.mutate();
                        else createOrg.mutate();
                      }}
                    >
                      <Field label="Organisation">
                        <Input
                          value={orgDraft.name}
                          placeholder="Organisation name"
                          onChange={(event) => setOrgDraft({ ...orgDraft, name: event.target.value })}
                        />
                      </Field>
                      <Field label="Status">
                        <select
                          value={orgDraft.status}
                          onChange={(event) => setOrgDraft({ ...orgDraft, status: event.target.value })}
                          className={selectClass + ' h-9 w-full text-prose'}
                        >
                          {ORG_STATUSES.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field
                        label="Applied"
                        hint="Optional, leave it blank"
                        error={fieldMessage(error, 'appliedOn')}
                      >
                        <DateInput
                          value={orgDraft.appliedOn}
                          onChange={(event) => setOrgDraft({ ...orgDraft, appliedOn: event.target.value })}
                        />
                      </Field>
                      <Field
                        label="Result"
                        hint="Optional, leave it blank"
                        error={fieldMessage(error, 'resultOn')}
                      >
                        <DateInput
                          value={orgDraft.resultOn}
                          onChange={(event) => setOrgDraft({ ...orgDraft, resultOn: event.target.value })}
                        />
                      </Field>
                      <div className="form-actions flex items-center gap-2 justify-self-start">
                        <Button
                          type="submit"
                          loading={createOrg.isPending || updateOrg.isPending}
                          disabled={!orgDraft.name.trim()}
                        >
                          {editingOrgId ? null : <Plus className="h-3.5 w-3.5" />}
                          {editingOrgId ? 'Save' : 'Add'}
                        </Button>
                        <Button type="button" variant="subtle" onClick={clearOrgForm}>
                          <X className="h-3.5 w-3.5" />
                          Cancel
                        </Button>
                      </div>
                      <div className="sm:col-span-2">
                        <Field label="GitHub org">
                          <Input
                            value={orgDraft.githubOrgUrl}
                            placeholder="https://github.com/org"
                            onChange={(event) => setOrgDraft({ ...orgDraft, githubOrgUrl: event.target.value })}
                          />
                        </Field>
                      </div>
                      <Field label="Technologies">
                        <Input
                          value={orgDraft.technologies}
                          placeholder="Python, Django"
                          onChange={(event) => setOrgDraft({ ...orgDraft, technologies: event.target.value })}
                        />
                      </Field>
                      <Field label="Docs explored">
                        <Input
                          value={orgDraft.docs}
                          placeholder="https://docs.example/guide"
                          onChange={(event) => setOrgDraft({ ...orgDraft, docs: event.target.value })}
                        />
                      </Field>
                      <Field label="Mentor">
                        <Input
                          value={orgDraft.mentorName}
                          placeholder="Mentor name"
                          onChange={(event) => setOrgDraft({ ...orgDraft, mentorName: event.target.value })}
                        />
                      </Field>
                      <div className="sm:col-span-2">
                        <Field label="Mentor handle">
                          <Input
                            value={orgDraft.mentorHandle}
                            placeholder="@handle or email"
                            onChange={(event) => setOrgDraft({ ...orgDraft, mentorHandle: event.target.value })}
                          />
                        </Field>
                      </div>
                      <div className="sm:col-span-3">
                        <Field label="Notes">
                          <Textarea
                            value={orgDraft.notes}
                            placeholder="What you found, who you spoke to, what to do next"
                            onChange={(event) => setOrgDraft({ ...orgDraft, notes: event.target.value })}
                          />
                        </Field>
                      </div>
                    </form>
                  ) : (
                    <Button
                      variant="subtle"
                      size="sm"
                      onClick={() => {
                        setEditingOrgId(null);
                        setOrgDraft(emptyOrg(programme._id));
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add an organisation
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div ref={programmeFormRef} className="mt-4">
        <h3 className="text-prose font-medium">{editingProgrammeId ? 'Edit programme' : 'Add a programme'}</h3>
        <form
          className="mt-2 grid grid-cols-1 form-row gap-3 sm:grid-cols-[minmax(0,1.4fr)_10rem_10rem_minmax(0,1.4fr)]"
          onSubmit={(event) => {
            event.preventDefault();
            if (!programmeDraft.name.trim()) return;
            if (editingProgrammeId) updateProgramme.mutate();
            else createProgramme.mutate();
          }}
        >
          <Field label="Programme">
            <Input
              value={programmeDraft.name}
              placeholder="GSoC"
              onChange={(event) => setProgrammeDraft({ ...programmeDraft, name: event.target.value })}
            />
          </Field>
          <Field label="Cycle">
            <Input
              value={programmeDraft.cycle}
              placeholder="2027"
              onChange={(event) => setProgrammeDraft({ ...programmeDraft, cycle: event.target.value })}
            />
          </Field>
          <Field label="Status">
            <select
              value={programmeDraft.status}
              onChange={(event) => setProgrammeDraft({ ...programmeDraft, status: event.target.value })}
              className={selectClass + ' h-9 w-full text-prose'}
            >
              {PROGRAMME_STATUSES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </Field>
          <Field label="URL">
            <Input
              value={programmeDraft.url}
              placeholder="https://summerofcode.withgoogle.com"
              onChange={(event) => setProgrammeDraft({ ...programmeDraft, url: event.target.value })}
            />
          </Field>
          <Field
            label="Opens"
            hint="Optional, leave it blank"
            error={fieldMessage(error, 'applicationOpensOn')}
          >
            <DateInput
              value={programmeDraft.opens}
              onChange={(event) => setProgrammeDraft({ ...programmeDraft, opens: event.target.value })}
            />
          </Field>
          <Field
            label="Closes"
            hint="Optional, leave it blank"
            error={fieldMessage(error, 'applicationClosesOn')}
          >
            <DateInput
              value={programmeDraft.closes}
              onChange={(event) => setProgrammeDraft({ ...programmeDraft, closes: event.target.value })}
            />
          </Field>
          <div className="form-actions flex items-center gap-2 justify-self-start">
            <Button
              type="submit"
              loading={createProgramme.isPending || updateProgramme.isPending}
              disabled={!programmeDraft.name.trim()}
            >
              {editingProgrammeId ? null : <Plus className="h-3.5 w-3.5" />}
              {editingProgrammeId ? 'Save' : 'Add'}
            </Button>
            {editingProgrammeId ? (
              <Button type="button" variant="subtle" onClick={clearProgrammeForm}>
                <X className="h-3.5 w-3.5" />
                Cancel
              </Button>
            ) : null}
          </div>
        </form>
      </div>
    </Card>
  );
}
