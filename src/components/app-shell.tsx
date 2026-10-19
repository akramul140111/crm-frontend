'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { fullName } from '@/lib/format';
import { useBranding, usePermissions } from '@/lib/hooks';
import { cx, Spinner } from './ui';

interface NavItem {
  href: string;
  label: string;
  icon: string;
  /** Shown when the user has any of these permissions. Empty = everyone. */
  anyOf: string[];
}

// Add an entry here when its page is built: tasks, users, roles, tenants, audit, settings.
const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Work',
    items: [{ href: '/leads', label: 'Leads', icon: '◉', anyOf: ['leads:read'] }],
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { me, can } = usePermissions();
  const { data: branding } = useBranding();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const appName = branding?.branding.appName ?? 'CliqCRM';
  const logo = branding?.branding.logoUrl;

  async function signOut() {
    setSigningOut(true);
    await fetch('/api/session', { method: 'DELETE' }).catch(() => undefined);
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears the old session's cached data
    window.location.assign('/login');
  }

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  const nav = (
    <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
      {NAV.map(({ section, items }) => {
        const visible = items.filter((i) => i.anyOf.length === 0 || i.anyOf.some(can));
        if (!visible.length) return null;
        return (
          <div key={section}>
            <div className="px-2 pb-1.5 text-xs font-medium uppercase tracking-wide text-muted">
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
                        ? 'bg-brand/10 font-medium text-brand'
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
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-30 flex w-60 flex-col border-r border-border bg-surface transition-transform md:translate-x-0',
          menuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-14 items-center gap-2 border-b border-border px-4">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- tenant logos live on arbitrary hosts
            <img src={logo} alt="" className="h-7 w-auto" />
          ) : (
            <span className="grid size-7 place-items-center rounded-md bg-brand font-bold text-brand-contrast">
              {appName[0]}
            </span>
          )}
          <span className="font-semibold">{appName}</span>
        </div>
        {nav}
        <div className="border-t border-border p-3">
          {me ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-medium">{fullName(me)}</div>
                <div className="truncate text-xs text-muted">{me.email}</div>
              </div>
              <button
                type="button"
                onClick={signOut}
                disabled={signingOut}
                className="rounded-md px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-text"
              >
                {signingOut ? <Spinner className="size-3" /> : 'Sign out'}
              </button>
            </div>
          ) : (
            <Spinner className="text-muted" />
          )}
        </div>
      </aside>
      {menuOpen && (
        <div className="fixed inset-0 z-20 bg-black/30 md:hidden" onClick={() => setMenuOpen(false)} />
      )}

      <div className="flex min-w-0 flex-1 flex-col md:pl-60">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-border bg-surface px-4 md:hidden">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
            className="rounded p-1.5 hover:bg-surface-2"
          >
            ☰
          </button>
          <span className="font-semibold">{appName}</span>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}

/** Shown in place of a page the user lacks permission for. */
export function RequirePermission({ anyOf, children }: { anyOf: string[]; children: ReactNode }) {
  const { me, can } = usePermissions();
  if (!me) return null;
  if (!anyOf.some(can)) {
    return (
      <div className="rounded-lg border border-border bg-surface p-8 text-center">
        <h1 className="text-lg font-semibold">No access</h1>
        <p className="mt-1 text-muted">
          Your role does not include access to this page. Ask a tenant owner if you need it.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}
