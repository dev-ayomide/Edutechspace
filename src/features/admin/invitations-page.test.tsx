import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { renderWithProviders } from '@/test/render'
import * as api from './api'
import { InvitationsPage } from './invitations-page'

vi.mock('./api', async (orig) => ({
  ...(await orig<typeof api>()),
  inviteLead: vi.fn(),
  listInvitations: vi.fn(),
  resendInvitation: vi.fn(),
  revokeInvitation: vi.fn(),
}))
vi.mock('@/features/stacks/api', () => ({
  stackKeys: { all: ['stacks'], summaries: ['stacks', 'summaries'] },
  listStacks: vi.fn().mockResolvedValue([
    { id: 'fe', name: 'Frontend Development', slug: 'frontend', is_active: true },
    { id: 'old', name: 'Retired', slug: 'retired', is_active: false },
  ]),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const invitation = {
  id: 'i1',
  email: 'pending@x.test',
  role: 'stack_lead' as const,
  stack_id: 'fe',
  status: 'pending' as const,
  created_at: '2026-10-01T00:00:00Z',
  last_sent_at: '2026-10-01T00:00:00Z',
  stack_name: 'Frontend Development',
  progress: 'sent' as const,
}

describe('InvitationsPage', () => {
  beforeEach(() => {
    vi.mocked(api.listInvitations).mockResolvedValue([invitation])
    vi.mocked(api.inviteLead).mockReset().mockResolvedValue({ status: 'invited' })
    vi.mocked(api.revokeInvitation).mockReset().mockResolvedValue(undefined)
  })

  it('validates the form before sending', async () => {
    renderWithProviders(<InvitationsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Send invitation' }))
    expect(await screen.findByText('Enter an email')).toBeInTheDocument()
    expect(screen.getByText('Choose a stack')).toBeInTheDocument()
    expect(api.inviteLead).not.toHaveBeenCalled()
  })

  it('only offers active stacks and sends the invitation', async () => {
    renderWithProviders(<InvitationsPage />)
    const select = await screen.findByLabelText('Stack')
    await screen.findByRole('option', { name: 'Frontend Development' })
    expect(screen.queryByRole('option', { name: 'Retired' })).not.toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Email'), 'new.lead@x.test')
    await userEvent.selectOptions(select, 'fe')
    await userEvent.click(screen.getByRole('button', { name: 'Send invitation' }))
    await waitFor(() => expect(api.inviteLead).toHaveBeenCalledWith('new.lead@x.test', 'fe'))
  })

  it('lists invitations and lets an admin revoke a pending one', async () => {
    renderWithProviders(<InvitationsPage />)
    expect(await screen.findByText('pending@x.test')).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: /Revoke invitation for pending@x.test/ }),
    )
    await waitFor(() => expect(api.revokeInvitation).toHaveBeenCalledWith('i1'))
  })

  it('shows how far people really got, and only offers Resend to those who have not joined', async () => {
    const accepted = { ...invitation, status: 'accepted' as const }
    vi.mocked(api.listInvitations).mockResolvedValue([
      { ...accepted, id: 's', email: 'sent@x.test', progress: 'sent' },
      { ...accepted, id: 'o', email: 'opened@x.test', progress: 'opened' },
      { ...accepted, id: 'j', email: 'joined@x.test', progress: 'joined' },
    ])
    renderWithProviders(<InvitationsPage />)
    const row = async (email: string) => (await screen.findByText(email)).closest('tr')!
    expect(await row('sent@x.test')).toHaveTextContent('Sent')
    expect(await row('opened@x.test')).toHaveTextContent('Link opened')
    expect(await row('joined@x.test')).toHaveTextContent('Joined')
    expect(screen.queryByText('accepted')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /joined@x.test/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Revoke/ })).not.toBeInTheDocument()

    vi.mocked(api.resendInvitation).mockResolvedValue({ kind: 'password' })
    await userEvent.click(screen.getByRole('button', { name: 'Resend invitation to opened@x.test' }))
    await waitFor(() => expect(api.resendInvitation).toHaveBeenCalledWith('o'))
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/password email/))
  })

  it('shows the reason when resending fails', async () => {
    vi.mocked(api.resendInvitation).mockRejectedValue(new Error('This person has already joined'))
    renderWithProviders(<InvitationsPage />)
    await userEvent.click(await screen.findByRole('button', { name: /Resend invitation/ }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('This person has already joined'))
  })
})
