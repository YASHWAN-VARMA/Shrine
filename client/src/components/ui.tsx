import type { Visibility } from '@/api/types';
import clsx from 'clsx';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';

// The small set of primitives the screens are built from. No component here knows about
// the API or the data.

type ButtonVariant = 'primary' | 'ghost' | 'subtle' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  loading?: boolean;
}

const buttonStyles: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent-strong disabled:opacity-40 disabled:saturate-50',
  ghost: 'border border-line text-ink hover:bg-raised disabled:opacity-50',
  subtle: 'text-muted hover:text-ink hover:bg-raised disabled:opacity-50',
  danger: 'border border-danger/40 text-danger hover:bg-danger/10 disabled:opacity-50',
};

export function Button({ variant = 'primary', size = 'md', loading, className, children, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-control font-medium transition disabled:cursor-not-allowed',
        size === 'sm' ? 'h-8 px-3 text-data' : 'h-9 px-4 text-prose',
        buttonStyles[variant],
        className
      )}
    >
      {loading ? <Spinner className="h-3.5 w-3.5" /> : null}
      {children}
    </button>
  );
}

// Selects do not inherit the page font, and the browser parks its own arrow against the
// right edge, so a select never lines up with the text input beside it. Every select in the
// app starts from this: the page font, a drawn chevron (styles/index.css .select-control),
// and the same left padding as Input. Height and type size stay with the caller, because a
// form row and a filter above a list want different ones.
export const selectClass =
  'select-control rounded-control border border-line bg-surface pl-3 text-ink focus:border-accent/60';

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...rest}
      className={clsx(
        'h-9 w-full rounded-control border border-line bg-surface px-3 text-prose text-ink',
        'placeholder:text-muted/70 focus:border-accent/60',
        className
      )}
    />
  );
}

// A date is picked, never typed. The browser's own picker keeps the value in the
// YYYY-MM-DD shape the API stores, so a stray word in a date box cannot reach the server,
// and an empty picker sends nothing at all.
export function DateInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type="date"
      {...rest}
      className={clsx(
        'h-9 w-full rounded-control border border-line bg-surface px-3 text-prose text-ink',
        '[color-scheme:dark] focus:border-accent/60',
        className
      )}
    />
  );
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...rest}
      className={clsx(
        'w-full rounded-control border border-line bg-surface px-3 py-2 text-prose text-ink',
        'placeholder:text-muted/70 focus:border-accent/60',
        className
      )}
    />
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      {/* A fixed label height is what lets a row of fields line up: every control starts at
          the same y, and a hint under one field cannot push its neighbour's box down. */}
      <span className="flex h-4 items-center whitespace-nowrap text-data uppercase tracking-wide text-muted">
        {label}
      </span>
      {children}
      {error ? (
        <span className="text-data text-danger">{error}</span>
      ) : hint ? (
        <span className="whitespace-nowrap text-data text-muted/80">{hint}</span>
      ) : null}
    </label>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={clsx('rounded-card border border-line bg-surface p-4', className)}>
      {children}
    </section>
  );
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'danger' }) {
  const tones = {
    neutral: 'border-line text-muted',
    accent: 'border-accent/45 bg-accent-soft/40 text-accent-strong',
    danger: 'border-danger/40 text-danger',
  } as const;
  // A pill is read as a shape, so the text has to sit in the middle of it: flex centring plus
  // leading-none does that, where padding alone left the label riding high in the pill.
  return (
    <span
      className={clsx(
        'inline-flex items-center justify-center rounded-full border px-2.5 py-1 text-prose leading-none',
        tones[tone]
      )}
    >
      {children}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={clsx(
        'inline-block animate-spin rounded-full border-2 border-current border-t-transparent',
        className ?? 'h-4 w-4'
      )}
      aria-hidden
    />
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-card border border-dashed border-line px-4 py-8 text-center">
      <p className="text-prose text-ink">{title}</p>
      <p className="mt-1 text-data text-muted">{body}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-card border border-danger/40 bg-danger/5 px-4 py-3">
      <p className="text-prose text-danger">{message}</p>
      {onRetry ? (
        <button className="mt-2 text-data text-ink underline" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

// Deleting is destructive enough to ask first, and the question names the record so it
// cannot be aimed at the wrong row. It sits in the row it belongs to, so the thing being
// deleted stays visible while the question is on screen.
export function ConfirmDelete({
  what,
  detail,
  pending,
  onConfirm,
  onCancel,
}: {
  what: string;
  detail: string;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-control border border-danger/40 bg-danger/5 px-3 py-2">
      <span className="text-data text-ink">
        Delete <span className="font-medium">{what}</span>? {detail}
      </span>
      <Button variant="danger" size="sm" loading={pending} onClick={onConfirm}>
        Delete
      </Button>
      <Button variant="subtle" size="sm" onClick={onCancel}>
        Keep it
      </Button>
    </div>
  );
}

export function Metric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-card border border-line bg-surface px-4 py-3">
      <p className="text-data uppercase tracking-wide text-muted">{label}</p>
      <p className="tabular mt-1 text-metric text-ink">{value}</p>
      {detail ? <p className="text-data text-muted">{detail}</p> : null}
    </div>
  );
}

// One control for every publishable record, so "who can see this" reads the same
// everywhere it appears. Private is the default in the schema; publishing is always a
// deliberate choice.
export const VISIBILITIES: Visibility[] = ['private', 'unlisted', 'public'];

export function VisibilitySelect({
  value,
  label,
  disabled,
  onChange,
}: {
  value: Visibility;
  label: string;
  disabled?: boolean;
  onChange: (value: Visibility) => void;
}) {
  return (
    <select
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as Visibility)}
      className={clsx(selectClass, 'h-8 text-data disabled:opacity-50')}
      aria-label={label}
    >
      {VISIBILITIES.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}
