import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { NextFunction, Request, Response } from 'express';

let adminClient: SupabaseClient | null = null;
let cachedConfigKey = '';

export function getSupabaseUrl(): string {
  return (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).trim();
}

export function getSupabaseAnonKey(): string {
  return (
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();
}

export function getSupabaseServiceRoleKey(): string {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
}

export interface SupabaseConfigStatus {
  configured: boolean;
  urlConfigured: boolean;
  serviceRoleConfigured: boolean;
  anonConfigured: boolean;
}

export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  const url = getSupabaseUrl();
  const serviceKey = getSupabaseServiceRoleKey();
  const anonKey = getSupabaseAnonKey();
  return {
    configured: Boolean(url && serviceKey),
    urlConfigured: Boolean(url),
    serviceRoleConfigured: Boolean(serviceKey),
    anonConfigured: Boolean(anonKey),
  };
}

export function getSupabaseAdmin(): SupabaseClient {
  const url = getSupabaseUrl();
  const serviceKey = getSupabaseServiceRoleKey();
  if (!url || !serviceKey) {
    throw new Error(
      'Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in environment secrets.'
    );
  }
  const key = `${url}|${serviceKey}`;
  if (!adminClient || cachedConfigKey !== key) {
    adminClient = createClient(url, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    cachedConfigKey = key;
  }
  return adminClient;
}

export function createSupabaseAnonClient(): SupabaseClient {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey() || getSupabaseServiceRoleKey();
  if (!url || !anonKey) {
    throw new Error('Supabase URL or Anon Key is missing.');
  }
  return createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function requireSupabaseMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (req.path === '/health') {
    next();
    return;
  }
  const status = getSupabaseConfigStatus();
  if (!status.configured) {
    res.status(503).json({
      error:
        'Supabase database is not connected yet. Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (plus VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY) in Secrets and run the SQL migrations.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    return;
  }
  next();
}

export async function ensureStorageBuckets(): Promise<void> {
  if (!getSupabaseConfigStatus().configured) return;
  const supabase = getSupabaseAdmin();
  const { data: buckets, error } = await supabase.storage.listBuckets();
  if (error) {
    console.warn('[Supabase Storage] Unable to list buckets:', error.message);
    return;
  }

  const existing = new Set((buckets || []).map((b) => b.id));
  const definitions = [
    {
      id: 'product-images',
      public: true,
      fileSizeLimit: 5 * 1024 * 1024,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    },
    {
      id: 'gallery-images',
      public: true,
      fileSizeLimit: 5 * 1024 * 1024,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    },
    {
      id: 'profile-images',
      public: true,
      fileSizeLimit: 2 * 1024 * 1024,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    },
  ];

  for (const def of definitions) {
    if (!existing.has(def.id)) {
      const { error: createErr } = await supabase.storage.createBucket(def.id, {
        public: def.public,
        fileSizeLimit: def.fileSizeLimit,
        allowedMimeTypes: def.allowedMimeTypes,
      });
      if (createErr) {
        console.warn(`[Supabase Storage] Failed creating bucket ${def.id}:`, createErr.message);
      }
    }
  }
}
