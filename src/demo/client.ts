/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * DEMO MODE ONLY. Looks like the Supabase client the app already uses, but everything runs in this browser tab on
 * made-up data (see seed.ts). Selected by `VITE_DEMO_MODE=true` in src/lib/supabase.ts.
 */
import { PgError, from, me, state, table } from './engine'
import { DEMO_PASSWORD } from './seed'
import { functions, rpcs } from './rpc'

const SESSION_KEY = 'runtech-demo-user'
type Listener = (event: string, session: any) => void
const listeners = new Set<Listener>()

const sessionFor = (id: string | null) => (id ? { access_token: 'demo', user: { id, email: table('profiles').find((p) => p.id === id)?.email } } : null)
const store = {
  get: () => {
    try {
      return sessionStorage.getItem(SESSION_KEY)
    } catch {
      return null
    }
  },
  set: (v: string | null) => {
    try {
      if (v) sessionStorage.setItem(SESSION_KEY, v)
      else sessionStorage.removeItem(SESSION_KEY)
    } catch {
      /* private mode: the demo still works, it just forgets the sign-in on reload */
    }
  },
}
const emit = (event: string) => listeners.forEach((l) => l(event, sessionFor(state.userId)))

const errorBody = (message: string, status = 400) => ({ context: new Response(JSON.stringify({ error: message }), { status }) })
const asError = (e: unknown) => {
  if (e instanceof PgError) return { code: e.code, message: e.message }
  throw e
}

const files = new Map<string, File>()
const bucket = (name: string) => ({
  upload: async (path: string, file: File) => {
    files.set(`${name}/${path}`, file)
    return { data: { path }, error: null }
  },
  remove: async (paths: string[]) => {
    paths.forEach((p) => files.delete(`${name}/${p}`))
    return { data: [], error: null }
  },
  createSignedUrl: async (path: string) => {
    const f = files.get(`${name}/${path}`)
    return f ? { data: { signedUrl: URL.createObjectURL(f) }, error: null } : { data: null, error: { code: 'not_found', message: 'This file is only a demo placeholder.' } }
  },
  getPublicUrl: (path: string) => ({ data: { publicUrl: files.has(`${name}/${path}`) ? URL.createObjectURL(files.get(`${name}/${path}`)!) : '' } }),
})

export function createDemoClient() {
  state.userId = store.get()
  if (state.userId && !me()) state.userId = null

  return {
    from,
    rpc: async (fn: string, args: any = {}) => {
      const impl = rpcs[fn]
      if (!impl) return { data: null, error: { code: 'P0001', message: `Not available in the demo (${fn}).` } }
      try {
        return { data: impl(args) ?? null, error: null }
      } catch (e) {
        return { data: null, error: asError(e) }
      }
    },
    functions: {
      invoke: async (name: string, opts: { body?: any } = {}) => {
        const impl = functions[name]
        if (!impl) return { data: null, error: errorBody(`Not available in the demo (${name}).`, 404) }
        try {
          return { data: impl(opts.body ?? {}), error: null }
        } catch (e) {
          return { data: null, error: errorBody(e instanceof PgError ? e.message : 'Something went wrong.') }
        }
      },
    },
    storage: { from: bucket },
    auth: {
      getSession: async () => ({ data: { session: sessionFor(state.userId) }, error: null }),
      onAuthStateChange: (cb: Listener) => {
        listeners.add(cb)
        return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } }
      },
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        const p = table('profiles').find((x) => x.email.toLowerCase() === email.trim().toLowerCase())
        if (!p || password !== DEMO_PASSWORD) return { data: null, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } }
        state.userId = p.id
        store.set(p.id)
        emit('SIGNED_IN')
        return { data: { session: sessionFor(p.id) }, error: null }
      },
      signOut: async () => {
        state.userId = null
        store.set(null)
        emit('SIGNED_OUT')
        return { error: null }
      },
      updateUser: async () => ({ data: {}, error: null }),
      resetPasswordForEmail: async () => ({ data: {}, error: null }),
    },
  }
}
