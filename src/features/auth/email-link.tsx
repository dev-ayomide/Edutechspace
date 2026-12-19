import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardTitle } from '@/components/ui/card'
import { confirmEmailLink, type EmailLinkType } from './api'

/** The one-time token carried by our invitation and password emails, if this visit came from one. */
// eslint-disable-next-line react-refresh/only-export-components
export function useEmailLink() {
  const [params, setParams] = useSearchParams()
  const tokenHash = params.get('token_hash')
  const type = params.get('type')
  if (!tokenHash || (type !== 'recovery' && type !== 'invite')) return null
  return {
    tokenHash,
    type: type as EmailLinkType,
    clear: () => setParams({}, { replace: true }),
  }
}

/**
 * The token is only used when the person presses the button. Mail scanners open every link in an email
 * before the reader does, and would otherwise use up a one-time link.
 */
export function ConfirmEmailLink({
  link,
  title,
  description,
  action,
  invalid,
}: {
  link: NonNullable<ReturnType<typeof useEmailLink>>
  title: string
  description: string
  action: string
  /** Shown when the link turns out to be expired or already used. */
  invalid: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [rejected, setRejected] = useState<string | null>(null)

  if (rejected === link.tokenHash) return invalid

  const confirm = async () => {
    setBusy(true)
    try {
      await confirmEmailLink(link.tokenHash, link.type)
      link.clear()
    } catch (e) {
      const status = (e as { status?: number }).status
      // No answer, too many tries or a server fault: the link is still good, so let them try again.
      if (status === undefined || status === 0 || status === 429 || status >= 500) {
        toast.error('We could not reach the server. Please wait a moment and try again.')
      } else {
        setRejected(link.tokenHash)
      }
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card lift="sm" className="p-8">
        <CardTitle as="h1" className="font-display text-3xl">
          {title}
        </CardTitle>
        <CardDescription className="mt-2">{description}</CardDescription>
        <Button className="mt-6 w-full" loading={busy} onClick={() => void confirm()}>
          {action}
        </Button>
      </Card>
    </div>
  )
}
