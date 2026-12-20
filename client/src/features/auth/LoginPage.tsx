import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { useAuth } from '@/store/auth';
import { ApiRequestError } from '@/api/client';
import { Button, Card, Field, Input } from '@/components/ui';

export function LoginPage() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signIn(email.trim(), password);
    } catch (caught) {
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not sign in.');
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
          <h1 className="text-prose font-medium text-ink">Sign in</h1>
          <p className="mt-1 text-data text-muted">
            One private account. Registration is closed, so use the account created on the server.
          </p>

          <form className="mt-5 flex flex-col gap-3" onSubmit={onSubmit}>
            <Field label="Email">
            <Input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </Field>
            <Field label="Password">
            <Input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>

            {error ? <p className="text-data text-danger">{error}</p> : null}

            <Button type="submit" loading={busy} className="mt-2">
              Sign in
            </Button>
          </form>
        </Card>

        <p className="mt-4 text-center text-data text-muted/80">
          Your journal, habits and history stay on your own server.
        </p>
      </div>
    </div>
  );
}
