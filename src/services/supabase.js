import { createClient } from '@supabase/supabase-js'

const configuredUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const configuredAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

// Temporary production hotfix: Vercel currently provides a whitespace-only anon
// key. Keep valid environment overrides (including local Supabase) working while
// falling back to the previously deployed public production client credentials.
// Remove these fallbacks once the Vercel production variables are corrected.
const SUPABASE_URL =
  configuredUrl || 'https://atvnjpwmydhqbxjgczti.supabase.co'
const SUPABASE_ANON_KEY =
  configuredAnonKey ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF0dm5qcHdteWRocWJ4amdjenRpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTQ0NTUxMTAsImV4cCI6MjA3MDAzMTExMH0.9EAsCCf9kC5GreyOXJv0b0K4zH08jT14jaG-omzf2ww'

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
