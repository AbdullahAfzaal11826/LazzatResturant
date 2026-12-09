import { ensureEnvAdminAccountSynced } from './adminAuthConfig.ts';
import { ensureStorageBuckets, getSupabaseAdmin, getSupabaseConfigStatus } from './supabase.ts';

export async function bootstrapSupabaseData(): Promise<void> {
  if (!getSupabaseConfigStatus().configured) {
    console.log(
      '[Supabase] Environment secrets not configured yet. App started in setup-ready mode (configure SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY to connect).'
    );
    return;
  }

  try {
    await ensureStorageBuckets();
    const supabase = getSupabaseAdmin();

    // Ensure singleton configuration rows exist if migrations ran partially
    await supabase.from('restaurant_settings').upsert({ id: 1 }, { onConflict: 'id', ignoreDuplicates: true });
    await supabase.from('loyalty_settings').upsert({ id: 1 }, { onConflict: 'id', ignoreDuplicates: true });
    await supabase
      .from('crm_segmentation_rules')
      .upsert({ id: 1 }, { onConflict: 'id', ignoreDuplicates: true });

    // Optional environment-configured admin bootstrap/sync (creates, promotes, or syncs password in Supabase Auth + profiles)
    await ensureEnvAdminAccountSynced();

    console.log('[Supabase] Connected and verified buckets & singletons.');
  } catch (err) {
    console.warn(
      '[Supabase Bootstrap Warning]',
      err instanceof Error ? err.message : 'Unable to verify Supabase tables (run migrations 001-004).'
    );
  }
}
