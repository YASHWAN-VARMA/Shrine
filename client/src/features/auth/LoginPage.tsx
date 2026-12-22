import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import { authApi } from '@/api/endpoints';
import { useAuth } from '@/store/auth';
import { ApiRequestError } from '@/api/client';
import { Button, Card, Field, Input } from '@/components/ui';
import { describeError } from '@/lib/formErrors';

type Mode = 'signin' | 'register';

export function LoginPage() {
  const { signIn, register } = useAuth();
  const status = useQuery({
    queryKey: ['registration-status'],
    queryFn: () => authApi.registrationStatus(),
    staleTime: Infinity,
    retry: false,
  });

  // A fresh server has no account and no way to make one from a shell on a hosted
  // instance, so the form is offered exactly while the server says registration is open.
  // After the first account exists the server closes it and this falls back to sign in.
  const registrationOpen = status.data?.open === true;

  const [chosen, setChosen] = useState<Mode | null>(null);
  const mode: Mode = chosen ?? (registrationOpen ? 'register' : 'signin');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'register') {
        await register(email.trim(), password, displayName.trim());
      } else {
        await signIn(email.trim(), password);
      }
    } catch (caught) {
      setError(describeError(caught, 'Could not continue.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-control border border-accent/40 text-accent">
            <CalendarDays className="h-4 w-4" />
          </span>
          <span className="text-xl font-semibold tracking-tight">Shrine</span>
        </div>

        <Card className="p-5">
          <h1 className="text-prose font-medium text-ink">
            {mode === 'register' ? 'Create your account' : 'Sign in'}
          </h1>
          <p className="mt-1 text-data text-muted">
            {mode === 'register'
              ? 'This server holds one account. Create it now; registration closes as soon as it exists.'
              : 'One private account. Everything you record stays on this server.'}
          </p>

          <form className="mt-5 flex flex-col gap-3" onSubmit={onSubmit}>
            {mode === 'register' ? (
              <Field label="Name">
                <Input
                  autoComplete="name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  minLength={2}
                  maxLength={60}
                  required
                />
              </Field>
            ) : null}

            <Field label="Email">
              <Input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </Field>

            <Field label="Password" hint={mode === 'register' ? 'At least 12 characters' : undefined}>
              <Input
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={mode === 'register' ? 12 : 1}
                maxLength={128}
                required
              />
            </Field>

            {error ? <p className="text-data text-danger">{error}</p> : null}

            <Button type="submit" loading={busy} className="mt-2">
              {mode === 'register' ? 'Create account' : 'Sign in'}
            </Button>
          </form>

          {registrationOpen ? (
            <button
              type="button"
              className="mt-4 text-data text-muted underline-offset-2 hover:text-ink hover:underline"
              onClick={() => {
                setError(null);
                setChosen(mode === 'register' ? 'signin' : 'register');
              }}
            >
              {mode === 'register' ? 'Already created it? Sign in' : 'Create the account'}
            </button>
          ) : null}
        </Card>

        <p className="mt-4 text-center text-data text-muted/80">
          Your journal, habits and history stay on your own server.
        </p>
      </div>
    </div>
  );
}
