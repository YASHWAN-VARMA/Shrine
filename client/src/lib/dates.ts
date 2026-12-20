// Day keys are strings ("2026-12-20"), never Date objects. The server owns "today"; the
// client only does arithmetic on a day key it was given, in UTC, so a timezone or a DST
// boundary cannot move a day.

export function shiftDay(dayKey: string, deltaDays: number): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day));
  shifted.setUTCDate(shifted.getUTCDate() + deltaDays);
  return shifted.toISOString().slice(0, 10);
}

export function daysBetween(fromKey: string, toKey: string): number {
  const from = Date.parse(fromKey + 'T00:00:00Z');
  const to = Date.parse(toKey + 'T00:00:00Z');
  return Math.round((to - from) / 86400000);
}

// "Sun, 20 Dec 2026" — formatted in UTC because the value is a calendar day, not an
// instant, so the browser's zone must not shift it.
export function formatDay(dayKey: string): string {
  const date = new Date(dayKey + 'T00:00:00Z');
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatShortDay(dayKey: string): string {
  const date = new Date(dayKey + 'T00:00:00Z');
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
}

export function relativeDayLabel(dayKey: string, todayKey: string): string {
  const delta = daysBetween(dayKey, todayKey);
  if (delta === 0) return 'Today';
  if (delta === 1) return 'Yesterday';
  if (delta === -1) return 'Tomorrow';
  return formatDay(dayKey);
}

export function formatClock(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}

export function percent(value: number | null): string {
  if (value === null || Number.isNaN(value)) return '—';
  return Math.round(value * 100) + '%';
}

// "1 status change" / "3 status changes": a count next to a noun reads as a bug when it
// says "1 status changes".
export function count(value: number, singular: string, plural?: string): string {
  return value + ' ' + (value === 1 ? singular : (plural ?? singular + 's'));
}
