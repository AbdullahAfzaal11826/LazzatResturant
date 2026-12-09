import crypto from 'crypto';
import { getSupabaseAdmin, getSupabaseConfigStatus } from './supabase.ts';

export interface EnvAdminConfig {
  configured: boolean;
  username: string;
  email: string;
  password: string;
}

export function normalizeAdminEmailInput(identifier: string): string {
  const clean = identifier.trim().toLowerCase();
  if (!clean) return '';
  if (clean.includes('@')) return clean;
  return `${clean}@lazatrestaurant.pk`;
}

export function getEnvAdminConfig(): EnvAdminConfig {
  const rawUsername = (process.env.ADMIN_USERNAME || '').trim().toLowerCase();
  const rawEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = (process.env.ADMIN_PASSWORD || '').trim();

  const username =
    rawUsername ||
    (rawEmail ? rawEmail.split('@')[0] : '') ||
    'admin';

  const email = rawEmail
    ? normalizeAdminEmailInput(rawEmail)
    : `${username}@lazatrestaurant.pk`;

  return {
    configured: Boolean(password.length >= 8),
    username,
    email,
    password,
  };
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export async function ensureEnvAdminAccountSynced(): Promise<EnvAdminConfig | null> {
  if (!getSupabaseConfigStatus().configured) return null;
  const cfg = getEnvAdminConfig();
  if (!cfg.configured) return null;

  const supabase = getSupabaseAdmin();

  const { data: byEmail } = await supabase
    .from('profiles')
    .select('id, email, role')
    .ilike('email', cfg.email)
    .maybeSingle();

  let targetId = byEmail?.id || '';
  let targetEmail = byEmail?.email || cfg.email;

  if (!targetId) {
    const { data: existingAdmin } = await supabase
      .from('profiles')
      .select('id, email, role')
      .in('role', ['super_admin', 'admin'])
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (existingAdmin && !process.env.ADMIN_EMAIL?.trim()) {
      targetId = existingAdmin.id;
      targetEmail = existingAdmin.email;
    }
  }

  if (targetId) {
    await supabase.auth.admin.updateUserById(targetId, {
      password: cfg.password,
      email_confirm: true,
    });
    await supabase
      .from('profiles')
      .update({ role: 'super_admin' })
      .eq('id', targetId);
    return { ...cfg, email: targetEmail };
  }

  const { data: createdAuth, error: createErr } = await supabase.auth.admin.createUser({
    email: cfg.email,
    password: cfg.password,
    email_confirm: true,
    user_metadata: {
      full_name: 'Lazat Administrator',
      username: cfg.username,
      phone: '+92 300 0000000',
    },
  });

  if (!createErr && createdAuth?.user) {
    await supabase
      .from('profiles')
      .upsert(
        {
          id: createdAuth.user.id,
          full_name: 'Lazat Administrator',
          email: cfg.email,
          phone: '+92 300 0000000',
          role: 'super_admin',
        },
        { onConflict: 'id' }
      );
    return cfg;
  }

  // Handle case where Supabase Auth user exists without a profile row
  const { data: listed } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
  const matchedAuthUser = listed?.users?.find(
    (u) => (u.email || '').toLowerCase() === cfg.email
  );
  if (matchedAuthUser) {
    await supabase.auth.admin.updateUserById(matchedAuthUser.id, {
      password: cfg.password,
      email_confirm: true,
    });
    await supabase
      .from('profiles')
      .upsert(
        {
          id: matchedAuthUser.id,
          full_name: 'Lazat Administrator',
          email: cfg.email,
          phone: '+92 300 0000000',
          role: 'super_admin',
        },
        { onConflict: 'id' }
      );
    return cfg;
  }

  return null;
}
