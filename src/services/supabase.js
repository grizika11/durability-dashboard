import { createClient } from '@supabase/supabase-js'

export function resolveSupabaseConfig(env = import.meta.env) {
  const url = env.VITE_SUPABASE_URL?.trim()
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim()

  if (!url || !anonKey) {
    throw new Error(
      'Missing Supabase configuration. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY before starting the dashboard.',
    )
  }

  return { url, anonKey }
}

const { url, anonKey } = resolveSupabaseConfig()

export const supabase = createClient(url, anonKey)
