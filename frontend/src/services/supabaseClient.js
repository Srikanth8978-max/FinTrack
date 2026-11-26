import { createClient } from '@supabase/supabase-js';

// Access public environment variables safely through Vite's import.meta.env
const env = import.meta.env || {};
const supabaseUrl = env.VITE_SUPABASE_URL;
const supabasePublishableKey =
  env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY;

// Check whether real Supabase credentials have been configured
export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabasePublishableKey &&
    supabaseUrl !== 'https://placeholder.supabase.co'
);

// Log an informative warning in development if credentials are missing
if (!isSupabaseConfigured && env.DEV) {
  console.warn(
    '[FinTrack] Supabase credentials not found. Please set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in frontend/.env'
  );
}

// Initialize Supabase client
export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabasePublishableKey || 'placeholder-publishable-key'
);

export default supabase;
