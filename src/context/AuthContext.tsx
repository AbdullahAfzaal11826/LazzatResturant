import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getMemoryToken, setMemoryToken } from '../lib/api';
import { getSupabaseClient, onSupabaseClientReady, setRealtimeAuthToken } from '../lib/supabase';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (data: {
    name: string;
    email: string;
    phone: string;
    password: string;
    date_of_birth?: string;
    marketing_consent?: boolean;
  }) => Promise<User>;
  adminLogin: (email: string, password: string) => Promise<User>;
  adminSetup: (data: { name: string; email: string; password: string }) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function syncBrowserSupabaseSession(token?: string | null, refreshToken?: string | null) {
  const client = getSupabaseClient();
  if (!client || !token || !refreshToken) return;
  try {
    await client.auth.setSession({ access_token: token, refresh_token: refreshToken });
  } catch {
    // ignore browser session sync failures; backend cookie & bearer token remain primary
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      if (!getMemoryToken()) {
        const client = getSupabaseClient();
        if (client) {
          const { data: sessData } = await client.auth.getSession().catch(() => ({ data: { session: null } }));
          if (sessData?.session?.access_token) {
            setMemoryToken(sessData.session.access_token);
            setRealtimeAuthToken(sessData.session.access_token);
          }
        }
      }
      const data = await apiFetch<{ user: User | null; token: string | null }>('/api/auth/me');
      setUser(data.user);
      setMemoryToken(data.token);
      setRealtimeAuthToken(data.token);
    } catch {
      setUser(null);
      setMemoryToken(null);
      setRealtimeAuthToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();

    let authUnsub: (() => void) | null = null;
    const attach = (client: ReturnType<typeof getSupabaseClient>) => {
      if (!client) return;
      if (authUnsub) authUnsub();
      if (!getMemoryToken()) {
        client.auth
          .getSession()
          .then(({ data }) => {
            if (data.session?.access_token && !getMemoryToken()) {
              setMemoryToken(data.session.access_token);
              setRealtimeAuthToken(data.session.access_token);
              refreshUser();
            }
          })
          .catch(() => {});
      }
      const { data: sub } = client.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') {
          setMemoryToken(null);
          setRealtimeAuthToken(null);
          setUser(null);
        } else if (session?.access_token) {
          setMemoryToken(session.access_token);
          setRealtimeAuthToken(session.access_token);
          if (event === 'TOKEN_REFRESHED') {
            refreshUser();
          }
        }
      });
      authUnsub = () => sub.subscription.unsubscribe();
    };

    attach(getSupabaseClient());
    const unsubReady = onSupabaseClientReady((client) => attach(client));

    return () => {
      unsubReady();
      if (authUnsub) authUnsub();
    };
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const data = await apiFetch<{ user: User; token: string; refreshToken?: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setMemoryToken(data.token);
    setRealtimeAuthToken(data.token);
    setUser(data.user);
    await syncBrowserSupabaseSession(data.token, data.refreshToken);
    return data.user;
  };

  const register = async (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    date_of_birth?: string;
    marketing_consent?: boolean;
  }) => {
    const data = await apiFetch<{ user: User; token: string; refreshToken?: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setMemoryToken(data.token);
    setRealtimeAuthToken(data.token);
    setUser(data.user);
    await syncBrowserSupabaseSession(data.token, data.refreshToken);
    return data.user;
  };

  const adminLogin = async (email: string, password: string) => {
    const data = await apiFetch<{ user: User; token: string; refreshToken?: string }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setMemoryToken(data.token);
    setRealtimeAuthToken(data.token);
    setUser(data.user);
    await syncBrowserSupabaseSession(data.token, data.refreshToken);
    return data.user;
  };

  const adminSetup = async (payload: { name: string; email: string; password: string }) => {
    const data = await apiFetch<{ user: User; token: string; refreshToken?: string }>('/api/admin/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setMemoryToken(data.token);
    setRealtimeAuthToken(data.token);
    setUser(data.user);
    await syncBrowserSupabaseSession(data.token, data.refreshToken);
    return data.user;
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
      const client = getSupabaseClient();
      if (client) {
        await client.auth.signOut().catch(() => {});
      }
    } finally {
      setMemoryToken(null);
      setRealtimeAuthToken(null);
      setUser(null);
    }
  };

  const isAdmin = Boolean(user && (user.role === 'admin' || user.role === 'super_admin'));

  return (
    <AuthContext.Provider
      value={{ user, loading, isAdmin, login, register, adminLogin, adminSetup, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
