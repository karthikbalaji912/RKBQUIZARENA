import { createClient, SupabaseClient } from '@supabase/supabase-js';

let clientInstance: SupabaseClient | null = null;
let initPromise: Promise<SupabaseClient | null> | null = null;
let resolvedConfig: { url: string; anonKey: string; configured: boolean } = {
  url: '',
  anonKey: '',
  configured: false,
};

function isValidSupabaseConfig(url?: string, anonKey?: string): boolean {
  if (!url || !anonKey) return false;
  if (url.includes('YOUR_PROJECT_REF') || anonKey.includes('YOUR_')) return false;
  return url.startsWith('http');
}

export async function initSupabaseClient(): Promise<SupabaseClient | null> {
  if (clientInstance) return clientInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    let url = (import.meta.env.VITE_SUPABASE_URL || '').trim();
    let anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

    if (!isValidSupabaseConfig(url, anonKey)) {
      try {
        const res = await fetch('/api/public-config');
        if (res.ok) {
          const data = (await res.json()) as {
            supabaseUrl?: string;
            supabaseAnonKey?: string;
            configured?: boolean;
          };
          if (data.configured && isValidSupabaseConfig(data.supabaseUrl, data.supabaseAnonKey)) {
            url = data.supabaseUrl || '';
            anonKey = data.supabaseAnonKey || '';
          }
        }
      } catch {
        // Backend config endpoint unreachable; leave unconfigured
      }
    }

    if (!isValidSupabaseConfig(url, anonKey)) {
      resolvedConfig = { url: '', anonKey: '', configured: false };
      return null;
    }

    resolvedConfig = { url, anonKey, configured: true };
    clientInstance = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    return clientInstance;
  })();

  return initPromise;
}

export function getSupabaseSync(): SupabaseClient | null {
  return clientInstance;
}

export function getResolvedSupabaseStatus() {
  return resolvedConfig;
}
