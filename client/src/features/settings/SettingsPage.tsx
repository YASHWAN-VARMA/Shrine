import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Monitor } from 'lucide-react';
import { settingsApi } from '@/api/endpoints';
import { ApiRequestError } from '@/api/client';
import { useAuth } from '@/store/auth';
import { formatDay } from '@/lib/dates';
import { PageHeader } from '@/components/layout';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Spinner } from '@/components/ui';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// One link per line, written as "label | url". A line with no label uses its url as the
// label, which is what a single pasted url means.
function parseLinks(text: string) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [label, url] = line.split('|').map((part) => part.trim());
      return url ? { label, url } : { label: line, url: line };
    });
}

export function SettingsPage() {
  const queryClient = useQueryClient();
  const { user, signOut } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [linksText, setLinksText] = useState('');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [weekStartsOn, setWeekStartsOn] = useState(1);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName);
    setHandle(user.handle ?? '');
    setHeadline(user.publicHeadline ?? '');
    setBio(user.publicBio ?? '');
    setLinksText((user.publicLinks ?? []).map((link) => link.label + ' | ' + link.url).join('\n'));
    setTimezone(user.timezone);
    setWeekStartsOn(user.weekStartsOn);
  }, [user]);

  const sessions = useQuery({ queryKey: ['sessions'], queryFn: () => settingsApi.sessions() });

  const saveProfile = useMutation({
    mutationFn: () =>
      settingsApi.updateProfile({
        displayName: displayName.trim(),
        handle: handle.trim() ? handle.trim() : null,
        timezone,
        weekStartsOn,
        publicHeadline: headline.trim() ? headline.trim() : null,
        publicBio: bio.trim() ? bio.trim() : null,
        publicLinks: parseLinks(linksText),
      }),
    onSuccess: () => {
      setError(null);
      setNotice('Profile saved.');
      void queryClient.invalidateQueries({ queryKey: ['auth'] });
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not save the profile.'),
  });

  const changePassword = useMutation({
    mutationFn: () => settingsApi.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setError(null);
      setNotice('Password changed. Every other device was signed out.');
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not change the password.'),
  });

  const revoke = useMutation({
    mutationFn: (id: string) => settingsApi.revokeSession(id),
    onSuccess: () => {
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['sessions'] });
    },
    onError: (caught) =>
      setError(caught instanceof ApiRequestError ? caught.message : 'Could not sign that device out.'),
  });

  return (
    <div>
      <PageHeader
        title="Settings"
        description="The account is a single one, created on the server. These are the fields it carries and the devices it is signed in on."
      />

      {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}
      {notice ? (
        <div className="mb-4 rounded-card border border-accent/40 bg-accent/5 px-4 py-2 text-prose text-ink">
          {notice}
        </div>
      ) : null}

      <Card className="mb-4">
        <h2 className="text-prose font-medium">Profile</h2>
        <form
          className="mt-3 grid grid-cols-1 items-end gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            setNotice(null);
            saveProfile.mutate();
          }}
        >
          <Field label="Display name">
            <Input value={displayName} maxLength={80} onChange={(event) => setDisplayName(event.target.value)} />
          </Field>
          <Field label="Handle">
            <Input value={handle} maxLength={40} placeholder="yash" onChange={(event) => setHandle(event.target.value)} />
          </Field>
          <Field label="Timezone" hint="Day keys are computed in this zone, on the server">
            <Input value={timezone} onChange={(event) => setTimezone(event.target.value)} />
          </Field>
          <Field label="Week starts on">
            <select
              value={weekStartsOn}
              onChange={(event) => setWeekStartsOn(Number(event.target.value))}
              className="h-9 rounded-control border border-line bg-surface px-2 text-prose text-ink"
            >
              {WEEKDAYS.map((day, index) => (
                <option key={day} value={index}>
                  {day}
                </option>
              ))}
            </select>
          </Field>
          <Button type="submit" loading={saveProfile.isPending} className="justify-self-start">
            Save profile
          </Button>
        </form>
      </Card>

      <Card className="mb-4">
        <h2 className="text-prose font-medium">Public profile</h2>
        <p className="mt-1 text-data text-muted">
          Only what you publish leaves this app. Records marked public, and anything you share by link, are readable at
          the read-only API; the server has to have it switched on first.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Headline" hint="One line, shown at the top of the public profile">
            <Input value={headline} maxLength={160} placeholder="e.g. Building things" onChange={(event) => setHeadline(event.target.value)} />
          </Field>
          <Field label="Links" hint="One per line, as label | https://url">
            <Input value={linksText} placeholder="e.g. GitHub | https://github.com/you" onChange={(event) => setLinksText(event.target.value)} />
          </Field>
        </div>
        <textarea
          value={bio}
          rows={5}
          maxLength={4000}
          onChange={(event) => setBio(event.target.value)}
          className="mt-3 w-full rounded-control border border-line bg-surface px-3 py-2 text-prose text-ink placeholder:text-muted/70 focus:border-accent/60"
          placeholder="A short paragraph about what you are working on."
          aria-label="Public bio"
        />
        <Button className="mt-3" loading={saveProfile.isPending} onClick={() => saveProfile.mutate()}>
          Save public profile
        </Button>
      </Card>

      <Card className="mb-4">
        <h2 className="text-prose font-medium">Password</h2>
        <form
          className="mt-3 grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            setNotice(null);
            changePassword.mutate();
          }}
        >
          <Field label="Current password">
            <Input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </Field>
          <Field label="New password">
            <Input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
          </Field>
          <Button
            type="submit"
            variant="ghost"
            loading={changePassword.isPending}
            disabled={!currentPassword || newPassword.length < 12}
            className="justify-self-start"
          >
            Change password
          </Button>
        </form>
        <p className="mt-2 text-data text-muted">
          At least 12 characters. Changing it signs every other device out.
        </p>
      </Card>

      <Card>
        <div className="mb-3 flex items-center gap-2">
          <Monitor className="h-4 w-4 text-muted" />
          <h2 className="text-prose font-medium">Devices</h2>
        </div>
        {sessions.isError ? (
          <ErrorState
            message={sessions.error instanceof ApiRequestError ? sessions.error.message : 'Could not load sessions.'}
            onRetry={() => void sessions.refetch()}
          />
        ) : null}
        {sessions.isLoading ? (
          <div className="flex items-center gap-2 text-prose text-muted">
            <Spinner /> Loading sessions…
          </div>
        ) : (sessions.data?.data ?? []).length === 0 ? (
          <EmptyState title="No active sessions" body="Sign in again to start one." />
        ) : (
          <ul className="flex flex-col gap-2">
            {(sessions.data?.data ?? []).map((session) => (
              <li key={session.id} className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block max-w-[520px] truncate text-prose">
                    {session.userAgent ?? 'Unknown device'}
                    {session.current ? ' · this device' : ''}
                  </span>
                  <span className="text-data text-muted">
                    last used {session.lastUsedAt ? formatDay(session.lastUsedAt.slice(0, 10)) : 'unknown'}
                    {session.createdAt ? ' · signed in ' + formatDay(session.createdAt.slice(0, 10)) : ''}
                  </span>
                </span>
                {session.current ? (
                  <Badge tone="accent">current</Badge>
                ) : (
                  <Button variant="subtle" size="sm" onClick={() => revoke.mutate(session.id)}>
                    Sign out
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3">
          <Button variant="ghost" size="sm" onClick={() => void signOut()}>
            Sign out of this device
          </Button>
        </div>
      </Card>
    </div>
  );
}
