import { supabase } from '@/lib/supabase'
import type { InviteRow } from './parse'

export type InviteStatus = 'invited' | 'added' | 'assigned' | 'duplicate' | 'invalid' | 'failed' | 'rate_limited'
export interface InviteResult {
  email: string
  status: InviteStatus
  message: string
}

/** The Edge Function takes at most 25 people per call, so larger lists are sent in batches. */
export const BATCH_SIZE = 25

async function errorMessage(error: unknown): Promise<string> {
  const response = (error as { context?: Response }).context
  if (response && typeof response.json === 'function') {
    const body = (await response.json().catch(() => null)) as { error?: string } | null
    if (body?.error) return body.error
  }
  return 'Could not send the invitations.'
}

export async function bulkInvite(
  stackId: string,
  role: 'student' | 'stack_lead',
  rows: Pick<InviteRow, 'email' | 'full_name'>[],
  onProgress?: (done: number, total: number) => void,
): Promise<InviteResult[]> {
  const results: InviteResult[] = []
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE)
    const { data, error } = await supabase.functions.invoke('bulk-invite', {
      body: { stack_id: stackId, role, rows: batch },
    })
    if (error) {
      const message = await errorMessage(error)
      // Keep what already went out; mark the rest of this batch so nothing is silently dropped.
      for (const r of batch) results.push({ email: r.email, status: 'failed', message })
      return results.concat(rows.slice(i + BATCH_SIZE).map((r) => ({ email: r.email, status: 'failed' as const, message: 'Not sent: ' + message })))
    }
    results.push(...(data as { results: InviteResult[] }).results)
    onProgress?.(Math.min(i + BATCH_SIZE, rows.length), rows.length)
  }
  return results
}
