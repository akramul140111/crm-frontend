'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { endpoints } from '@/lib/endpoints'
import { fullName } from '@/lib/format'
import { useBranding, usePermissions } from '@/lib/hooks'
import { Spinner } from '@/components/atoms'
import { cx } from '@/lib/cx'
import { ModeToggle } from './mode-toggle'

interface NavItem {
  href: string
  label: string
  icon: string
  /** Shown when the user has any of these permissions. Empty = everyone. */
  anyOf: string[]
}

// Add an entry here when its page is built: tasks, users, roles, tenants, audit, settings.
const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Work',
    items: [{ href: '/leads', label: 'Leads', icon: '◉', anyOf: ['leads:read'] }],
  },
  {
    section: 'Foundation',
    items: [{ href: '/design-system', label: 'Design system', icon: '◇', anyOf: [] }],
  },
]

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { me, can } = usePermissions()
  const { data: branding } = useBranding()
  const [menuOpen, setMenuOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  const appName = branding?.branding.appName ?? 'CliqCRM'
  const logo = branding?.branding.logoUrl

  async function signOut() {
    setSigningOut(true)
    await endpoints.session.logout().catch(() => undefined)
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears the old session's cached data
    window.location.assign('/login')
  }

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)

  const nav = (
    <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
      {NAV.map(({ section, items }) => {
        const visible = items.filter((i) => i.anyOf.length === 0 || i.anyOf.some(can))
        if (!visible.length) return null
        return (
          <div key={section}>
            <div className="text-muted-foreground px-2 pb-1.5 text-xs font-medium tracking-wide uppercase">
              {section}
            </div>
            <ul className="flex flex-col gap-0.5">
              {visible.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={cx(
                      'flex items-center gap-2.5 rounded-md px-2 py-1.5',
                      isActive(item.href)
                        ? 'bg-brand/10 text-brand font-medium'
                        : 'text-text hover:bg-surface-2',
                    )}
                  >
                    <span aria-hidden className="w-4 text-center">
                      {item.icon}
                    </span>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </nav>
  )

  return (
    <div className="flex min-h-screen">
      <aside
        className={cx(
          'border-border bg-surface fixed inset-y-0 left-0 z-30 flex w-60 flex-col border-r transition-transform md:translate-x-0',
          menuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="border-border flex h-14 items-center gap-2 border-b px-4">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- tenant logos live on arbitrary hosts
            <img src={logo} alt="" className="h-7 w-auto" />
          ) : (
            <span className="bg-brand text-brand-contrast grid size-7 place-items-center rounded-md font-bold">
              {appName[0]}
            </span>
          )}
          <span className="font-semibold">{appName}</span>
        </div>
        {nav}
        <div className="border-border border-t p-3">
          <div className="mb-2">
            <ModeToggle />
          </div>
          {me ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-medium">{fullName(me)}</div>
                <div className="text-muted-foreground truncate text-xs">{me.email}</div>
              </div>
              <button
                type="button"
                onClick={signOut}
                disabled={signingOut}
                className="text-muted-foreground hover:bg-surface-2 hover:text-text rounded-md px-2 py-1 text-xs"
              >
                {signingOut ? <Spinner className="size-3" /> : 'Sign out'}
              </button>
            </div>
          ) : (
            <Spinner className="text-muted-foreground" />
          )}
        </div>
      </aside>
      {menuOpen && (
        <div className="fixed inset-0 z-20 bg-black/30 md:hidden" onClick={() => setMenuOpen(false)} />
      )}

      <div className="flex min-w-0 flex-1 flex-col md:pl-60">
        <header className="border-border bg-surface sticky top-0 z-10 flex h-14 items-center gap-3 border-b px-4 md:hidden">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
            className="hover:bg-surface-2 rounded p-1.5"
          >
            ☰
          </button>
          <span className="font-semibold">{appName}</span>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  )
}
