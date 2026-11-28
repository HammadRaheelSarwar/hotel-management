import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './env.js';

let supabaseAdmin: SupabaseClient | null = null;
let supabasePublic: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey || env.supabaseUrl.includes('your-project-ref')) {
    return null;
  }
  if (!supabaseAdmin) {
    supabaseAdmin = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return supabaseAdmin;
}

export function getSupabasePublic(): SupabaseClient | null {
  if (!env.supabaseUrl || !env.supabaseAnonKey || env.supabaseUrl.includes('your-project-ref')) {
    return null;
  }
  if (!supabasePublic) {
    supabasePublic = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return supabasePublic;
}
