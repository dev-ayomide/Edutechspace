import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Users } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { FormField } from '@/components/form-field'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState, LoadingState } from '@/components/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Table, Td, Th } from '@/components/ui/table'
import { BulkInviteDialog } from '@/features/invites/bulk-invite-dialog'
import { listStacks, stackKeys } from '@/features/stacks/api'
import { friendlyError } from '@/lib/errors'
import type { InvitationProgress } from '@/types/domain'
import { adminKeys, inviteLead, listInvitations, resendInvitation, revokeInvitation } from './api'

const schema = z.object({
  email: z.string().trim().min(1, 'Enter an email').email('Enter a valid email'),
  stack_id: z.string().min(1, 'Choose a stack'),
})
type FormValues = z.infer<typeof schema>

const progressBadge: Record<
  InvitationProgress,
  { label: string; variant: 'warning' | 'success' | 'neutral' }
> = {
  sent: { label: 'Sent', variant: 'neutral' },
  opened: { label: 'Link opened', variant: 'warning' },
  joined: { label: 'Joined', variant: 'success' },
  revoked: { label: 'Revoked', variant: 'neutral' },
  removed: { label: 'Account deleted', variant: 'neutral' },
}

const date = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export function InvitationsPage() {
  const queryClient = useQueryClient()
  const [bulkOpen, setBulkOpen] = useState(false)
  const stacks = useQuery({ queryKey: stackKeys.all, queryFn: listStacks })
  const invitations = useQuery({ queryKey: adminKeys.invitations, queryFn: listInvitations })
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', stack_id: '' },
  })

  const invite = useMutation({
    mutationFn: (v: FormValues) => inviteLead(v.email, v.stack_id),
    onSuccess: async (result, v) => {
      toast.success(
        result.status === 'assigned'
          ? `${v.email} is already a stack lead and now leads this stack too.`
          : `Invitation sent to ${v.email}.`,
      )
      reset()
      await queryClient.invalidateQueries({ queryKey: adminKeys.invitations })
      await queryClient.invalidateQueries({ queryKey: stackKeys.all })
      await queryClient.invalidateQueries({ queryKey: adminKeys.overview })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : friendlyError(e)),
  })

  const revoke = useMutation({
    mutationFn: (id: string) => revokeInvitation(id),
    onSuccess: async () => {
      toast.success('Invitation revoked.')
      await queryClient.invalidateQueries({ queryKey: adminKeys.invitations })
      await queryClient.invalidateQueries({ queryKey: adminKeys.overview })
    },
    onError: (e) => toast.error(friendlyError(e)),
  })

  const resend = useMutation({
    mutationFn: (inv: { id: string; email: string }) => resendInvitation(inv.id),
    onSuccess: async ({ kind }, inv) => {
      toast.success(
        kind === 'password'
          ? `${inv.email} had already opened the link, so we sent a password email to finish setting up.`
          : `Invitation sent again to ${inv.email}. Only the newest link works.`,
      )
      await queryClient.invalidateQueries({ queryKey: adminKeys.invitations })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : friendlyError(e)),
  })

  const activeStacks = stacks.data?.filter((s) => s.is_active) ?? []

  return (
    <>
      <PageHeader
        title="Lead invitations"
        description="Invite stack leads or students by email. They set their own password."
        actions={
          <Button variant="outline" onClick={() => setBulkOpen(true)}>
            <Users className="size-4" aria-hidden="true" />
            Invite many at once
          </Button>
        }
      />
      <BulkInviteDialog open={bulkOpen} onOpenChange={setBulkOpen} stacks={activeStacks} allowLeads />
      <Card className="mb-8">
        <CardTitle>Invite a stack lead</CardTitle>
        <CardDescription className="mt-1">
          If the person is already a stack lead, they are added to the chosen stack without a new
          email.
        </CardDescription>
        <form
          onSubmit={handleSubmit((v) => invite.mutate(v))}
          className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start"
          noValidate
        >
          <FormField id="invite-email" label="Email" error={errors.email?.message}>
            <Input
              id="invite-email"
              type="email"
              autoComplete="off"
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? 'invite-email-error' : undefined}
              {...register('email')}
            />
          </FormField>
          <FormField id="invite-stack" label="Stack" error={errors.stack_id?.message}>
            <Select
              id="invite-stack"
              aria-invalid={!!errors.stack_id}
              aria-describedby={errors.stack_id ? 'invite-stack-error' : undefined}
              {...register('stack_id')}
            >
              <option value="">Select a stack</option>
              {activeStacks.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </FormField>
          <Button type="submit" className="sm:mt-[1.625rem]" loading={invite.isPending}>
            Send invitation
          </Button>
        </form>
      </Card>

      <h2 className="text-lg font-semibold">Invitations</h2>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">
        “Link opened” means they clicked the email but have not finished setting up their account.
      </p>
      {invitations.isPending && <LoadingState rows={2} />}
      {invitations.error && (
        <ErrorState
          message={friendlyError(invitations.error)}
          onRetry={() => void invitations.refetch()}
        />
      )}
      {invitations.data && invitations.data.length === 0 && (
        <EmptyState
          title="No invitations yet"
          description="Invitations you send appear here with their status."
        />
      )}
      {invitations.data && invitations.data.length > 0 && (
        <Table>
          <thead>
            <tr>
              <Th>Email</Th>
              <Th>Role</Th>
              <Th>Stack</Th>
              <Th>Status</Th>
              <Th>Last sent</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {invitations.data.map((inv) => (
              <tr key={inv.id}>
                <Td className="font-medium">{inv.email}</Td>
                <Td>{inv.role === 'stack_lead' ? 'Stack lead' : 'Student'}</Td>
                <Td>{inv.stack_name}</Td>
                <Td>
                  <Badge variant={progressBadge[inv.progress].variant}>
                    {progressBadge[inv.progress].label}
                  </Badge>
                </Td>
                <Td>{date(inv.last_sent_at)}</Td>
                <Td>
                  <div className="flex justify-end gap-1">
                    {(inv.progress === 'sent' || inv.progress === 'opened') && (
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Resend invitation to ${inv.email}`}
                        loading={resend.isPending && resend.variables.id === inv.id}
                        disabled={resend.isPending}
                        onClick={() => resend.mutate(inv)}
                      >
                        Resend
                      </Button>
                    )}
                    {inv.status === 'pending' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Revoke invitation for ${inv.email}`}
                        loading={revoke.isPending && revoke.variables === inv.id}
                        onClick={() => revoke.mutate(inv.id)}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  )
}
