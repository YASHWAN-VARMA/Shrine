import { ApiRequestError } from '@/api/client';

// A server validation answer is a list of {path, message}, one per field. Two things
// happen to it here: the path becomes a field's own sentence so it can be shown beside
// the box, and anything unmapped becomes one plain line rather than the raw payload.
export interface FieldIssue {
  path: string;
  message: string;
}

const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  title: 'Title',
  summary: 'Summary',
  topic: 'Topic',
  goal: 'Goal',
  url: 'URL',
  repoUrl: 'Repository URL',
  githubOrgUrl: 'GitHub org URL',
  liveUrl: 'Live URL',
  problemUrl: 'Problem URL',
  applicationOpensOn: 'Opens',
  applicationClosesOn: 'Closes',
  appliedOn: 'Applied on',
  resultOn: 'Result on',
  contactedOn: 'Contacted on',
  dueOn: 'Due',
  solvedOn: 'Solved on',
  startedOn: 'Started on',
  completedOn: 'Completed on',
  mergedOn: 'Merged on',
  dayKey: 'Day',
  category: 'Category',
  status: 'Status',
  kind: 'Kind',
  module: 'Module',
  cycle: 'Cycle',
  technologies: 'Technologies',
  docsExplored: 'Docs explored',
  mentorContacts: 'Mentor',
  mentorName: 'Mentor name',
  notes: 'Notes',
  description: 'Description',
  targetValue: 'Target',
  unit: 'Unit',
  proficiency: 'Proficiency',
  difficulty: 'Difficulty',
  email: 'Email',
  password: 'Password',
  displayName: 'Display name',
  handle: 'Handle',
  timezone: 'Timezone',
  programmeId: 'Programme',
  organisationId: 'Organisation',
  visibility: 'Visibility',
};

const prettify = (path: string) =>
  path
    .replace(/\[\d+\]/g, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (character) => character.toUpperCase());

// Our validators write their own sentences; zod's defaults do not. Anything that is not
// already a sentence for a person is replaced rather than shown.
function sentenceForMessage(message: string): string {
  const trimmed = message.trim();
  if (/^Use YYYY-MM-DD\.$/i.test(trimmed)) return 'Use a date like 2027-03-01.';
  if (/^Required$/i.test(trimmed)) return 'This is needed.';
  if (/invalid url/i.test(trimmed)) return 'That does not look like a web address.';
  if (/must contain at least|too small|nonempty/i.test(trimmed)) return 'This cannot be empty.';
  if (/too big|too long|at most/i.test(trimmed)) return 'That is longer than this field allows.';
  if (/^Expected|^Invalid|^Unrecognized|^Required,|zod/i.test(trimmed)) return 'That value is not valid here.';
  return trimmed;
}

export function fieldIssues(error: unknown): FieldIssue[] {
  if (!(error instanceof ApiRequestError)) return [];
  if (!Array.isArray(error.details)) return [];
  return error.details
    .filter(
      (detail): detail is FieldIssue =>
        Boolean(detail) &&
        typeof detail === 'object' &&
        typeof (detail as FieldIssue).path === 'string' &&
        typeof (detail as FieldIssue).message === 'string'
    )
    .map((detail) => ({ path: detail.path, message: detail.message }));
}

export function fieldMessage(error: unknown, path: string): string | null {
  const issue = fieldIssues(error).find(
    (candidate) => candidate.path === path || candidate.path.endsWith('.' + path)
  );
  if (!issue) return null;
  const label = FIELD_LABELS[path] ?? prettify(path);
  return label + ': ' + sentenceForMessage(issue.message);
}

// The one line at the top of a form. It names the fields when the server named them, and
// otherwise says what happened without repeating the server's own wording.
export function describeError(error: unknown, fallback: string): string {
  if (error instanceof ApiRequestError) {
    const issues = fieldIssues(error);
    if (issues.length === 1) return fieldMessage(error, issues[0].path) as string;
    if (issues.length > 1) {
      return issues
        .map((issue) => FIELD_LABELS[issue.path] ?? prettify(issue.path))
        .join(', ') + ': check the marked fields.';
    }
    if (error.status >= 500) return 'The server could not answer that just now. Try again in a moment.';
    if (error.status === 0 || error.code === 'NETWORK_ERROR') {
      return 'Could not reach the server. Check the connection and try again.';
    }
    if (error.message && error.message !== 'Request validation failed.') {
      return sentenceForMessage(error.message);
    }
    return fallback;
  }
  return fallback;
}
