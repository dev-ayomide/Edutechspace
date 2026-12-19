import * as DialogPrimitive from '@radix-ui/react-dialog'
import { LogOut, Menu, X } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/auth-context'
import { homeForRole } from '@/features/auth/roles'
import { cn } from '@/lib/utils'
import { areaLabel, navByRole, type NavItem } from '@/routes/nav'
import type { Role } from '@/types/domain'
import { ThemeToggle } from './theme'
import { useDocumentTitle } from './use-document-title'

const skipLink =
  'bg-primary text-primary-foreground sr-only z-50 rounded-md px-4 py-2 font-bold focus:not-sr-only focus:absolute focus:top-2 focus:left-2'

/** Student top bar: text tabs with an underline for the current page, like the big course platforms. */
const tabClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex h-16 items-center border-b-2 px-1 text-sm font-semibold whitespace-nowrap transition-colors',
    isActive
      ? 'border-foreground text-foreground'
      : 'border-transparent text-muted-foreground hover:text-foreground',
  )

/** Lead and admin menu rows, in the sidebar and in the phone drawer. */
const sideClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex min-h-12 items-center gap-3 rounded-xl px-3 text-[15px] transition-colors md:min-h-10 md:text-sm',
    isActive
      ? 'bg-primary/10 font-semibold text-primary'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
  )

/** The menu as a list, with a small heading above each group. Profile lives in the account block below. */
function NavList({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const listed = items.filter((item) => !item.to.endsWith('/profile'))
  return (
    <ul className="flex flex-col gap-0.5">
      {listed.map((item, i) => (
        <li key={item.to}>
          {item.group && item.group !== listed[i - 1]?.group && (
            <p className="px-3 pt-5 pb-1.5 text-xs font-semibold text-muted-foreground">
              {item.group}
            </p>
          )}
          <NavLink to={item.to} end={item.end} onClick={onNavigate} className={sideClass}>
            <item.icon className="size-[18px] shrink-0" aria-hidden="true" />
            {item.label}
          </NavLink>
        </li>
      ))}
    </ul>
  )
}

function Avatar() {
  const { profile } = useAuth()
  const initials = (profile?.full_name ?? profile?.email ?? '?')
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
  return (
    <span
      aria-hidden="true"
      className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-brand-foreground"
    >
      {initials}
    </span>
  )
}

function useProfilePath() {
  const { profile } = useAuth()
  return profile ? `${homeForRole(profile.role)}/profile` : '/'
}

function SignOutButton({ compact }: { compact?: boolean }) {
  const { signOut } = useAuth()
  return (
    <Button variant="ghost" size="sm" onClick={() => void signOut()}>
      <LogOut className="size-4" aria-hidden="true" />
      <span className={compact ? 'sr-only' : undefined}>Sign out</span>
    </Button>
  )
}

/** Name, profile link, theme and sign out: the bottom of the sidebar and of the phone drawer. */
function AccountBlock({ onNavigate }: { onNavigate?: () => void }) {
  const { profile } = useAuth()
  const to = useProfilePath()
  return (
    <div className="border-t p-3">
      <NavLink to={to} onClick={onNavigate} className={sideClass} aria-label="Your profile">
        <Avatar />
        <span className="min-w-0">
          <span className="block truncate font-semibold text-foreground">
            {profile?.full_name ?? profile?.email}
          </span>
          <span className="block text-xs font-normal text-muted-foreground">View profile</span>
        </span>
      </NavLink>
      <div className="mt-2 flex items-center justify-between">
        <SignOutButton />
        <ThemeToggle />
      </div>
    </div>
  )
}

/** Phones: one slim bar. The menu button opens a drawer with everything in it. */
function PhoneBar({ role }: { role: Role }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const to = useProfilePath()
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-1 border-b bg-background px-2 md:hidden">
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Trigger
          aria-label="Open menu"
          className="grid size-11 place-items-center rounded-xl hover:bg-muted"
        >
          <Menu className="size-6" aria-hidden="true" />
        </DialogPrimitive.Trigger>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/50" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="drawer fixed inset-y-0 left-0 z-50 flex w-[min(20rem,86vw)] flex-col bg-background shadow-float"
          >
            <div className="flex h-16 shrink-0 items-center justify-between border-b pr-2 pl-4">
              <DialogPrimitive.Title className="text-sm font-semibold">
                {areaLabel[role]} menu
              </DialogPrimitive.Title>
              <DialogPrimitive.Close
                aria-label="Close menu"
                className="grid size-11 place-items-center rounded-xl hover:bg-muted"
              >
                <X className="size-5" aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>
            <nav
              aria-label={`${areaLabel[role]} navigation`}
              className="flex-1 overflow-y-auto p-3"
            >
              <NavList items={navByRole[role]} onNavigate={close} />
            </nav>
            <AccountBlock onNavigate={close} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
      <Link to="/" aria-label="RUNTech Space home" className="mr-auto">
        <Logo className="[&_img]:h-8" />
      </Link>
      <Link to={to} aria-label="Your profile" className="grid size-11 place-items-center">
        <Avatar />
      </Link>
    </header>
  )
}

/**
 * Shared shell for the student, lead and admin areas. Navigation comes from routes/nav.ts.
 * Students get a top tab bar (few destinations, content-first); leads and admins get a sidebar (many tools).
 * On phones all three get the same bar and drawer.
 */
export function AppShell({ role }: { role: Role }) {
  useDocumentTitle()
  const items = navByRole[role]
  const { profile } = useAuth()
  const to = useProfilePath()

  if (role === 'student') {
    return (
      <div className="flex min-h-dvh flex-col bg-background">
        <a href="#main" className={skipLink}>
          Skip to content
        </a>
        <PhoneBar role={role} />
        <header className="sticky top-0 z-30 hidden border-b bg-background md:block">
          <div className="mx-auto flex max-w-7xl items-center gap-x-8 px-6">
            <Link to="/" aria-label="RUNTech Space home" className="flex h-16 items-center">
              <Logo className="[&_img]:h-8" />
            </Link>
            <nav aria-label={`${areaLabel[role]} navigation`}>
              <ul className="flex gap-5 lg:gap-6">
                {items
                  .filter((item) => !item.to.endsWith('/profile'))
                  .map((item) => (
                    <li key={item.to}>
                      <NavLink to={item.to} end={item.end} className={tabClass}>
                        {item.label}
                      </NavLink>
                    </li>
                  ))}
              </ul>
            </nav>
            <div className="ml-auto flex items-center gap-1">
              <Link
                to={to}
                className="flex items-center gap-2 rounded-full"
                aria-label="Your profile"
              >
                <span className="hidden max-w-40 truncate text-sm font-semibold lg:block">
                  {profile?.full_name ?? profile?.email}
                </span>
                <Avatar />
              </Link>
              <ThemeToggle />
              <SignOutButton compact />
            </div>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 md:py-10">
          <Outlet />
        </main>
      </div>
    )
  }

  return (
    <div className="flex min-h-dvh flex-col bg-surface md:flex-row">
      <a href="#main" className={skipLink}>
        Skip to content
      </a>
      <PhoneBar role={role} />
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-background md:flex">
        <div className="px-4 pt-5">
          <Link to="/" aria-label="RUNTech Space home">
            <Logo className="[&_img]:h-8" />
          </Link>
          <p className="mt-5 px-3 text-xs font-bold tracking-wider text-muted-foreground uppercase">
            {areaLabel[role]}
          </p>
        </div>
        <nav aria-label={`${areaLabel[role]} navigation`} className="flex-1 overflow-y-auto p-3">
          <NavList items={items} />
        </nav>
        <AccountBlock />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
