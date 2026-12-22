import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const PLACEHOLDER_MARKERS = ['your-project', 'your_supabase', 'example.com', 'placeholder', 'changeme'];

function readTrimmedEnv(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isPlaceholder(value: string): boolean {
  const lower = value.toLowerCase();
  return PLACEHOLDER_MARKERS.some((marker) => lower.includes(marker));
}

function isValidHttpUrl(rawUrl: string): boolean {
  if (!rawUrl || isPlaceholder(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidAnonKey(rawKey: string): boolean {
  if (!rawKey || isPlaceholder(rawKey)) return false;
  // Support both legacy JWT anon keys and newer sb_publishable_* keys.
  return rawKey.length >= 20;
}

const rawUrl = readTrimmedEnv(import.meta.env.VITE_SUPABASE_URL);
const rawAnonKey = readTrimmedEnv(import.meta.env.VITE_SUPABASE_ANON_KEY);

const hasUrl = rawUrl.length > 0;
const hasKey = rawAnonKey.length > 0;

let configError: string | null = null;
let validConfig = false;

if (!hasUrl && !hasKey) {
  configError = null;
  validConfig = false;
} else if (!isValidHttpUrl(rawUrl)) {
  configError = 'قيمة VITE_SUPABASE_URL غير صالحة. تم تفعيل وضع المعاينة المحلي تلقائياً.';
  validConfig = false;
} else if (!isValidAnonKey(rawAnonKey)) {
  configError = 'قيمة VITE_SUPABASE_ANON_KEY غير صالحة أو ناقصة. تم تفعيل وضع المعاينة المحلي تلقائياً.';
  validConfig = false;
} else {
  validConfig = true;
}

function createSafeClient(): { client: SupabaseClient | null; error: string | null } {
  if (!validConfig) {
    return { client: null, error: configError };
  }
  try {
    const client = createClient(rawUrl, rawAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    });
    return { client, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'تعذّر تهيئة عميل Supabase.';
    return {
      client: null,
      error: `فشل تهيئة Supabase (${message}). تم تفعيل وضع المعاينة المحلي تلقائياً.`,
    };
  }
}

const initialized = createSafeClient();

export const supabase: SupabaseClient | null = initialized.client;
export const isSupabaseConfigured: boolean = supabase !== null;
export const isDemoMode: boolean = !isSupabaseConfigured;
export const supabaseConfigError: string | null = initialized.error;

if (supabaseConfigError && typeof console !== 'undefined') {
  console.warn('[Awn Config]', supabaseConfigError);
}

/**
 * Ensures an active Supabase client exists before calling live backend operations.
 */
export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'لم يتم ضبط مفاتيح Supabase بعد (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).'
    );
  }
  return supabase;
}
