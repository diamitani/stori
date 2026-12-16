/**
 * Supabase connection settings shared by auth, storage and metering.
 *
 * SUPABASE_URL               https://<project-ref>.supabase.co
 * SUPABASE_ANON_KEY          public anon / publishable key (used for sign up + sign in)
 * SUPABASE_SERVICE_ROLE_KEY  secret service key (server only — never sent to the browser)
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseSettings {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

export function getSupabaseSettings(): SupabaseSettings | null {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const anonKey =
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
    '';
  if (!url || !serviceRoleKey) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return null;
    return { url: parsed.origin, serviceRoleKey, anonKey: anonKey || serviceRoleKey };
  } catch {
    return null;
  }
}

/** True only when Supabase Auth can be used (needs the public anon key too). */
export function isSupabaseAuthConfigured(): boolean {
  const s = getSupabaseSettings();
  return Boolean(s && s.anonKey && s.anonKey !== s.serviceRoleKey);
}

let adminClient: SupabaseClient | null = null;

/** Service-role client: bypasses RLS. Server-side only. */
export function getSupabaseAdmin(): SupabaseClient | null {
  const s = getSupabaseSettings();
  if (!s) return null;
  if (!adminClient) {
    adminClient = createClient(s.url, s.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return adminClient;
}

/** A fresh anon client per auth call so sessions never leak between users. */
export function createSupabaseAnonClient(): SupabaseClient | null {
  const s = getSupabaseSettings();
  if (!s || !isSupabaseAuthConfigured()) return null;
  return createClient(s.url, s.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
