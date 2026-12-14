import { useQueryClient } from '@tanstack/react-query'
import { Download, FileUp } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { FormField } from '@/components/form-field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Select } from '@/components/ui/select'
import { Table, Td, Th } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { friendlyError } from '@/lib/errors'
import type { Stack } from '@/types/domain'
import { bulkInvite, type InviteResult, type InviteStatus } from './api'
import { INVITE_TEMPLATE, parseInvites } from './parse'

const label: Record<InviteStatus, string> = {
  invited: 'Invitation sent',
  added: 'Added to the stack',
  assigned: 'Assigned to the stack',
  duplicate: 'Already invited or in the stack',
  invalid: 'Not a valid email',
  failed: 'Could not invite',
  rate_limited: 'Send later (email limit)',
}
const tone: Record<InviteStatus, 'success' | 'neutral' | 'warning' | 'danger'> = {
  invited: 'success',
  added: 'success',
  assigned: 'success',
  duplicate: 'neutral',
  invalid: 'danger',
  failed: 'danger',
  rate_limited: 'warning',
}

function save(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Invite many people at once. Admins can invite stack leads or students to any stack; a stack lead invites students
 * to their own stack. Paste emails or upload a CSV, check the list, send. Each person gets their own result.
 */
export function BulkInviteDialog({
  open,
  onOpenChange,
  stacks,
  defaultStackId,
  allowLeads,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  stacks: Pick<Stack, 'id' | 'name'>[]
  defaultStackId?: string
  allowLeads: boolean
}) {
  const queryClient = useQueryClient()
  const [role, setRole] = useState<'student' | 'stack_lead'>('student')
  const [stackId, setStackId] = useState(defaultStackId ?? '')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [progress, setProgress] = useState<[number, number] | null>(null)
  const [results, setResults] = useState<InviteResult[] | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const effectiveStack = stackId || defaultStackId || stacks[0]?.id || ''
  const parsed = useMemo(() => parseInvites(text), [text])
  const nameOf = (email: string) => parsed.rows.find((r) => r.email === email)?.full_name ?? ''
  const stackName = stacks.find((s) => s.id === effectiveStack)?.name ?? ''

  const send = async (rows: { email: string; full_name: string }[], previous: InviteResult[] = []) => {
    setSending(true)
    setProgress([0, rows.length])
    try {
      const fresh = await bulkInvite(effectiveStack, role, rows, (d, t) => setProgress([d, t]))
      const kept = previous.filter((p) => !fresh.some((f) => f.email === p.email))
      setResults([...kept, ...fresh])
      const ok = fresh.filter((r) => ['invited', 'added', 'assigned'].includes(r.status)).length
      toast.success(`${ok} of ${fresh.length} done.`)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin'] }),
        queryClient.invalidateQueries({ queryKey: ['roster'] }),
        queryClient.invalidateQueries({ queryKey: ['stacks'] }),
        queryClient.invalidateQueries({ queryKey: ['lead'] }),
      ])
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setSending(false)
      setProgress(null)
    }
  }

  const close = (o: boolean) => {
    if (sending) return
    onOpenChange(o)
    if (!o) {
      setResults(null)
      setText('')
    }
  }
  const retryable = results?.filter((r) => r.status === 'rate_limited' || r.status === 'failed') ?? []

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        className="max-w-2xl"
        title={results ? 'Invitations sent' : 'Invite many people'}
        description={
          results
            ? 'Here is what happened to each email. You can download this list.'
            : 'Paste emails (one per line, or copied from a spreadsheet) or upload a CSV. Everyone gets an email to set their own password.'
        }
      >
        {!results ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {allowLeads && (
                <FormField id="bulk-role" label="Invite as">
                  <Select id="bulk-role" value={role} onChange={(e) => setRole(e.target.value as 'student' | 'stack_lead')}>
                    <option value="student">Students</option>
                    <option value="stack_lead">Stack leads</option>
                  </Select>
                </FormField>
              )}
              <FormField id="bulk-stack" label="Stack">
                <Select id="bulk-stack" value={effectiveStack} onChange={(e) => setStackId(e.target.value)}>
                  {stacks.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                <FileUp className="size-4" aria-hidden="true" />
                Upload a CSV
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/plain"
                className="sr-only"
                aria-label="Choose a file of emails"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (f) setText(await f.text())
                }}
              />
              <Button type="button" variant="ghost" size="sm" onClick={() => save('invite-template.csv', INVITE_TEMPLATE)}>
                <Download className="size-4" aria-hidden="true" />
                Template
              </Button>
            </div>
            <div>
              <label htmlFor="bulk-emails" className="mb-1.5 block text-sm font-medium">
                Emails (add a name after the email if you have it)
              </label>
              <Textarea
                id="bulk-emails"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={'ada.obi@example.com, Ada Obi\nchidi@example.com'}
                className="min-h-36 font-mono text-sm"
                spellCheck={false}
              />
            </div>
            {text.trim() && (
              <div aria-live="polite" className="space-y-1 text-sm">
                <p className="font-semibold">
                  {parsed.rows.length} {parsed.rows.length === 1 ? 'person' : 'people'} ready for {stackName}
                  {role === 'stack_lead' ? ' as stack leads' : ''}
                </p>
                {parsed.duplicates > 0 && <p className="text-muted-foreground">{parsed.duplicates} repeated {parsed.duplicates === 1 ? 'email was' : 'emails were'} removed.</p>}
                {parsed.invalid.length > 0 && (
                  <p className="text-danger">
                    {parsed.invalid.length} {parsed.invalid.length === 1 ? 'line has' : 'lines have'} no valid email and will be skipped (for example line {parsed.invalid[0]!.line}: “{parsed.invalid[0]!.text}”).
                  </p>
                )}
                {parsed.rows.length > 25 && (
                  <p className="text-muted-foreground">Large lists are sent in batches. Email providers cap how many emails go out per hour, so some may need a second round.</p>
                )}
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => close(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={parsed.rows.length === 0 || !effectiveStack}
                loading={sending}
                onClick={() => void send(parsed.rows)}
              >
                {sending && progress ? `Sending ${progress[0]} of ${progress[1]}` : `Send ${parsed.rows.length || ''} ${parsed.rows.length === 1 ? 'invitation' : 'invitations'}`}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="max-h-72 overflow-y-auto">
              <Table>
                <thead>
                  <tr>
                    <Th>Email</Th>
                    <Th>Result</Th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => (
                    <tr key={r.email}>
                      <Td>
                        <span className="font-medium">{r.email}</span>
                        {nameOf(r.email) && <span className="block text-xs text-muted-foreground">{nameOf(r.email)}</span>}
                      </Td>
                      <Td>
                        <Badge variant={tone[r.status]}>{label[r.status]}</Badge>
                        {r.message && <span className="mt-1 block text-xs text-muted-foreground">{r.message}</span>}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => save('invitation-results.csv', 'email,result,note\n' + results.map((r) => `${r.email},${label[r.status]},"${r.message}"`).join('\n'))}
              >
                <Download className="size-4" aria-hidden="true" />
                Download results
              </Button>
              {retryable.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  loading={sending}
                  onClick={() => void send(retryable.map((r) => ({ email: r.email, full_name: nameOf(r.email) })), results)}
                >
                  Retry {retryable.length}
                </Button>
              )}
              <Button type="button" onClick={() => close(false)}>
                Done
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
