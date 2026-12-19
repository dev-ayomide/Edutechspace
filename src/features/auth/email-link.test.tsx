import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PasswordInput } from '@/components/ui/password-input'
import { renderWithProviders } from '@/test/render'
import { AcceptInvitePage } from './accept-invite-page'
import { confirmEmailLink } from './api'
import { ResetPasswordPage } from './reset-password-page'

vi.mock('./auth-context', () => ({
  useAuth: () => ({ status: 'unauthenticated', session: null, role: undefined }),
}))
vi.mock('./api', () => ({ confirmEmailLink: vi.fn(), updatePassword: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

describe('email links', () => {
  beforeEach(() => {
    vi.mocked(confirmEmailLink).mockReset().mockResolvedValue(undefined)
  })

  it('does not use the token until the button is pressed', async () => {
    renderWithProviders(<ResetPasswordPage />, '/?token_hash=abc&type=recovery')
    expect(confirmEmailLink).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(confirmEmailLink).toHaveBeenCalledWith('abc', 'recovery'))
  })

  it('says so when the link was already used', async () => {
    vi.mocked(confirmEmailLink).mockRejectedValue(Object.assign(new Error('x'), { status: 403 }))
    renderWithProviders(<AcceptInvitePage />, '/?token_hash=abc&type=invite')
    await userEvent.click(screen.getByRole('button', { name: 'Accept invitation' }))
    expect(await screen.findByText('This invitation link has expired')).toBeInTheDocument()
  })

  it('keeps the link usable after a server error', async () => {
    vi.mocked(confirmEmailLink).mockRejectedValue(Object.assign(new Error('x'), { status: 500 }))
    renderWithProviders(<ResetPasswordPage />, '/?token_hash=abc&type=recovery')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled())
    expect(screen.queryByText('This reset link is not valid')).not.toBeInTheDocument()
  })
})

describe('PasswordInput', () => {
  it('shows and hides what was typed', async () => {
    renderWithProviders(<PasswordInput aria-label="Password" />)
    const input = screen.getByLabelText('Password')
    expect(input).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(input).toHaveAttribute('type', 'text')
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(input).toHaveAttribute('type', 'password')
  })
})
