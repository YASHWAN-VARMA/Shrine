import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { authApi } from '@/api/endpoints';
import { refreshSession, setAccessToken } from '@/api/client';
import type { User } from '@/api/types';

// Session state for the app. The access token stays in memory inside the API client; this
// context holds the user and the three states the UI needs: loading, signed in, signed out.

type Status = 'loading' | 'signed-in' | 'signed-out';

interface AuthContextValue {
  status: Status;
  user: User | null;
  signIn: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<User | null>(null);

  // A reload has no access token, but the httpOnly refresh cookie may still be live, so
  // one refresh decides whether this is a returning session.
  useEffect(() => {
    let cancelled = false;

    async function restore() {
      const refreshed = await refreshSession();
      if (!refreshed) {
        if (!cancelled) setStatus('signed-out');
        return;
      }
      try {
        const me = await authApi.me();
        if (cancelled) return;
        setUser(me);
        setStatus('signed-in');
      } catch {
        if (!cancelled) setStatus('signed-out');
      }
    }

    void restore();
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await authApi.login(email, password);
    setAccessToken(result.accessToken);
    setUser(result.user);
    setStatus('signed-in');
  }, []);

  const register = useCallback(async (email: string, password: string, displayName: string) => {
    const result = await authApi.register({ email, password, displayName });
    setAccessToken(result.accessToken);
    setUser(result.user);
    setStatus('signed-in');
  }, []);

  const signOut = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setAccessToken(null);
      setUser(null);
      setStatus('signed-out');
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, signIn, register, signOut }),
    [status, user, signIn, register, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
