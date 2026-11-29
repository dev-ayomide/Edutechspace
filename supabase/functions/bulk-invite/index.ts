// Edge Function: invite many people at once (admins invite stack leads or students; a stack lead invites students
// into their own stacks).
//
// For every row the database function is called AS THE CALLER, so Postgres decides who may invite whom:
//   role "stack_lead" -> create_lead_invitation()    (admins only)
//   role "student"    -> create_student_invitation() (admins, or the stack's own leads)
// A new email gets a pending invitation and an invite email (sent with the service role). If the email cannot be
// sent, that invitation is revoked so nothing is left half-done. If Supabase's email rate limit is hit, the rest of
// the batch is reported as "rate_limited" so it can be sent later.
//
// Body: { stack_id, role, rows: [{ email, full_name? }] }, at most 25 rows per call (the app sends batches).
// Secrets: SITE_URL. SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
// Deploy: supabase functions deploy bulk-invite
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_ROWS = 25

type Status = 'invited' | 'added' | 'assigned' | 'duplicate' | 'invalid' | 'failed' | 'rate_limited'
interface Result {
  email: string
  status: Status
  message: string
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const authorization = req.headers.get('Authorization')
  if (!authorization) return json({ error: 'You must be signed in.' }, 401)

  let body: { stack_id?: unknown; role?: unknown; rows?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid request body.' }, 400)
  }
  const stackId = String(body.stack_id ?? '')
  const role = body.role === 'stack_lead' ? 'stack_lead' : body.role === 'student' ? 'student' : null
  if (!UUID.test(stackId)) return json({ error: 'Choose a stack.' }, 400)
  if (!role) return json({ error: 'Choose whether you are inviting students or stack leads.' }, 400)
  if (!Array.isArray(body.rows) || body.rows.length === 0) return json({ error: 'Add at least one email.' }, 400)
  if (body.rows.length > MAX_ROWS) return json({ error: `Send at most ${MAX_ROWS} people per request.` }, 400)

  const siteUrl = Deno.env.get('SITE_URL')
  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!siteUrl || !url || !anonKey || !serviceKey) return json({ error: 'The server is not configured.' }, 500)

  const asCaller = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  })
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
  const redirectTo = `${siteUrl.replace(/\/$/, '')}/accept-invite`

  const results: Result[] = []
  let rateLimited = false
  const seen = new Set<string>()

  for (const raw of body.rows as { email?: unknown; full_name?: unknown }[]) {
    const email = String(raw?.email ?? '').trim().toLowerCase()
    const fullName = String(raw?.full_name ?? '').trim().slice(0, 120)
    if (!EMAIL.test(email) || email.length > 254) {
      results.push({ email, status: 'invalid', message: 'Not a valid email address.' })
      continue
    }
    if (seen.has(email)) {
      results.push({ email, status: 'duplicate', message: 'Listed more than once.' })
      continue
    }
    seen.add(email)
    if (rateLimited) {
      results.push({ email, status: 'rate_limited', message: 'Email limit reached. Send this one later.' })
      continue
    }

    const { data: invitationId, error } = await asCaller.rpc(
      role === 'stack_lead' ? 'create_lead_invitation' : 'create_student_invitation',
      { p_email: email, p_stack_id: stackId },
    )
    if (error) {
      if (error.code === '42501') {
        // The caller may not invite here at all: stop early, nothing else in this batch would work either.
        return json({ error: role === 'stack_lead' ? 'Only admins can invite stack leads.' : 'You can only invite students to your own stacks.' }, 403)
      }
      const already = /already/i.test(error.message)
      results.push({ email, status: already ? 'duplicate' : 'failed', message: error.message })
      continue
    }
    if (invitationId === null) {
      results.push({ email, status: role === 'stack_lead' ? 'assigned' : 'added', message: '' })
      continue
    }

    const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo,
      data: fullName ? { full_name: fullName } : undefined,
    })
    if (inviteError) {
      await admin.from('invitations').update({ status: 'revoked' }).eq('id', invitationId)
      const limited = inviteError.status === 429 || /rate limit/i.test(inviteError.message) || inviteError.code === 'over_email_send_rate_limit'
      if (limited) rateLimited = true
      results.push({
        email,
        status: limited ? 'rate_limited' : 'failed',
        message: limited ? 'Email limit reached. Send this one later.' : 'The invitation email could not be sent.',
      })
      continue
    }
    results.push({ email, status: 'invited', message: '' })
  }
  return json({ results })
})
