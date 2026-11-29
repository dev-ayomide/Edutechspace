import { createClient } from '@supabase/supabase-js'
import { createDemoClient } from '@/demo/client'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/** True only in the investor-demo build (VITE_DEMO_MODE=true): no backend, made-up data, one-click demo logins. */
export const IS_DEMO = import.meta.env.VITE_DEMO_MODE === 'true'

function makeClient() {
  if (IS_DEMO) return createDemoClient() as unknown as ReturnType<typeof createClient>
  if (!url || !anonKey) {
    throw new Error(
      'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Copy .env.example to .env and fill them in.',
    )
  }
  return createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  })
}

/** The single Supabase client. Only feature `api/` modules should import this. */
export const supabase = makeClient()
