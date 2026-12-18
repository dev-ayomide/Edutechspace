// Edge Function: send an invitation email again (admin only).
//
// 1. Calls resend_invitation() AS THE CALLER, so the database enforces "admins only" and refuses people who joined.
// 2. Sends the email with the service role:
//    - link never opened  -> the invite email again, with a fresh link (the old link stops working)
//    - link opened, set-up not finished -> Supabase will not re-invite a confirmed address, so they get the
//      password email instead. Its link opens the same "finish setting up your account" page.
//
// Secrets: SITE_URL. SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
// Deploy: supabase functions deploy resend-invitation
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const authorization = req.headers.get('Authorization')
  if (!authorization) return json({ error: 'You must be signed in.' }, 401)

  let body: { invitation_id?: unknown }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid request body.' }, 400)
  }
  const invitationId = String(body.invitation_id ?? '')
  if (!UUID.test(invitationId)) return json({ error: 'Unknown invitation.' }, 400)

  const siteUrl = Deno.env.get('SITE_URL')
  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!siteUrl || !url || !anonKey || !serviceKey) return json({ error: 'The server is not configured.' }, 500)

  const asCaller = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  })
  const { data, error } = await asCaller.rpc('resend_invitation', { p_invitation_id: invitationId }).single()
  if (error) {
    const forbidden = error.code === '42501'
    return json({ error: forbidden ? 'Only admins can resend invitations.' : error.message }, forbidden ? 403 : 400)
  }
  const { email, progress } = data as { email: string; progress: 'sent' | 'opened' }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
  const redirectTo = `${siteUrl.replace(/\/$/, '')}/accept-invite`
  const { error: sendError } =
    progress === 'opened'
      ? await admin.auth.resetPasswordForEmail(email, { redirectTo })
      : await admin.auth.admin.inviteUserByEmail(email, { redirectTo })
  if (sendError) {
    const limited = sendError.status === 429 || /rate limit/i.test(sendError.message)
    return limited
      ? json({ error: 'Too many emails were sent just now. Wait a few minutes and try again.' }, 429)
      : json({ error: 'The email could not be sent. Please try again.' }, 502)
  }
  return json({ status: 'resent', kind: progress === 'opened' ? 'password' : 'invite' })
})
