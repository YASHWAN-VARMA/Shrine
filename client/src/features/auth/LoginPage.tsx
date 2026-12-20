import { useState } from 'react';
import { useAuth } from '@/store/auth';
import { ApiRequestError } from '@/api/client';
import { Button, Field, Input } from '@/components/ui';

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
    <div className="flex min-h-full items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <h1 className="text-lg font-semibold tracking-tight">Shrine</h1>
        <p className="mt-1 text-prose text-muted">
          One private account. Registration is closed, so sign in with the account created on the
          server.
        </p>

        <form className="mt-6 flex flex-col gap-3" onSubmit={onSubmit}>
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

          <Button type="submit" loading={busy} className="mt-1">
            Sign in
          </Button>
        </form>
      </div>
    </div>
  );
}
