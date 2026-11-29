import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { signInWithPassword } from '@/features/auth/api'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './seed'

/** DEMO MODE ONLY: one-click sign-in for the three roles, shown on the login page of the demo build. */
export function DemoLogin() {
  const [busy, setBusy] = useState<string | null>(null)
  const go = async (email: string) => {
    setBusy(email)
    try {
      await signInWithPassword(email, DEMO_PASSWORD)
    } catch {
      toast.error('Could not open the demo account.')
    } finally {
      setBusy(null)
    }
  }
  return (
    <div className="mb-6 rounded-2xl border border-border bg-muted/50 p-4" data-testid="demo-login">
      <p className="text-sm font-semibold">Demo: choose who to sign in as</p>
      <p className="mt-0.5 text-sm text-muted-foreground">Everything here is sample data. Nothing is saved.</p>
      <div className="mt-3 grid gap-2">
        {DEMO_ACCOUNTS.map((a) => (
          <Button key={a.email} type="button" variant="outline" className="h-auto justify-between py-2.5 text-left" loading={busy === a.email} onClick={() => void go(a.email)}>
            <span>
              <span className="block font-semibold">{a.label}: {a.name}</span>
              <span className="block text-xs font-normal text-muted-foreground">{a.note}</span>
            </span>
          </Button>
        ))}
      </div>
    </div>
  )
}

/** A thin reminder on every page that this is the demo build. */
export function DemoBanner() {
  return (
    <div role="note" className="fixed bottom-3 left-3 z-50 rounded-full bg-foreground px-3.5 py-1.5 text-xs font-medium text-background shadow-lg">
      Demo with sample data. Changes reset when you refresh.
    </div>
  )
}
