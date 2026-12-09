import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const initialUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const initialPublicKey = (
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  ''
).trim();

function buildBrowserClient(url: string, publicKey: string): SupabaseClient {
  return createClient(url, publicKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  });
}

export let supabase: SupabaseClient | null =
  initialUrl && initialPublicKey ? buildBrowserClient(initialUrl, initialPublicKey) : null;

export let isSupabaseBrowserConfigured = Boolean(supabase);

const listeners = new Set<(client: SupabaseClient | null) => void>();
let pendingRealtimeToken: string | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  return supabase;
}

export function setRealtimeAuthToken(token: string | null): void {
  pendingRealtimeToken = token;
  if (supabase) {
    supabase.realtime.setAuth(token ?? null).catch(() => {});
  }
}

export function onSupabaseClientReady(listener: (client: SupabaseClient | null) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function ensureBrowserSupabase(url?: string, publicKey?: string): SupabaseClient | null {
  const cleanUrl = (url || '').trim();
  const cleanKey = (publicKey || '').trim();
  if (supabase || !cleanUrl || !cleanKey) {
    if (supabase && pendingRealtimeToken) {
      supabase.realtime.setAuth(pendingRealtimeToken).catch(() => {});
    }
    return supabase;
  }
  supabase = buildBrowserClient(cleanUrl, cleanKey);
  isSupabaseBrowserConfigured = true;
  if (pendingRealtimeToken) {
    supabase.realtime.setAuth(pendingRealtimeToken).catch(() => {});
  }
  for (const fn of listeners) {
    fn(supabase);
  }
  return supabase;
}
