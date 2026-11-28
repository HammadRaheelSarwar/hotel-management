import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';
let supabaseAdmin = null;
let supabasePublic = null;
export function getSupabaseAdmin() {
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
export function getSupabasePublic() {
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
//# sourceMappingURL=supabase.js.map