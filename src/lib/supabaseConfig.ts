import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

export function isSupabaseConfigured(): boolean {
  return Boolean(
    import.meta.env.VITE_SUPABASE_URL?.trim() &&
      import.meta.env.VITE_SUPABASE_ANON_KEY?.trim(),
  )
}

export async function getSupabaseClientAsync(): Promise<SupabaseClient<Database>> {
  const { getSupabaseClient } = await import('./supabase')
  return getSupabaseClient()
}
