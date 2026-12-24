import { createClient } from '@supabase/supabase-js'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim()
const supabaseKey = (import.meta.env.VITE_SUPABASE_KEY || '').trim()

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey)

export const supabaseConfigError = isSupabaseConfigured
  ? null
  : 'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_KEY in your .env file and restart the dev server.'

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey)
  : null

export function getSupabaseUrl() {
  return supabaseUrl
}

export function requireSupabase() {
  if (!supabase) {
    throw new Error(supabaseConfigError)
  }
  return supabase
}