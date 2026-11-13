'use client'

import { LockIcon } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { findNavMatch, isItemAccessible } from '@/features/team-admin/navigation/nav-config'
import { TEAM_ADMIN_HOME, crmPath, splitCrmPath } from '@/features/team-admin/navigation/paths'
import { useTeamAdminSession } from '@/features/team-admin/session/use-team-admin-session'
import { homeFor } from '@/lib/auth/roles'

function Notice({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: { href: string; label: string }
}) {
  return (
    <Card role="alert" className="max-w-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LockIcon className="size-5" aria-hidden />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      {action && (
        <CardContent>
          <Link href={action.href} className={buttonVariants({ variant: 'outline' })}>
            {action.label}
          </Link>
        </CardContent>
      )}
    </Card>
  )
}

/**
 * Wraps every page of the Team Admin area. Before the page shows it checks, from the signed-in session: that there is
 * one, that it is a Team Admin's, that the organization has a CRM switched on, that the CRM in the URL is one of them,
 * and that the page's permission and modules are held. A page that is not allowed shows a message, not its content, so
 * typing a URL does not get around the sidebar. Who may enter `/team-admin` at all is decided first, by `src/proxy.ts`.
 */
export function TeamAdminAccessGate({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const session = useTeamAdminSession()

  if (session.status === 'loading') return <ComingSoonSkeleton />
  if (session.status === 'unauthenticated') {
    return (
      <Notice
        title="Your session has ended"
        description="Sign in again to continue."
        action={{ href: '/login', label: 'Go to sign in' }}
      />
    )
  }
  if (session.status === 'forbidden') {
    return (
      <Notice
        title="This area is for Team Admins"
        description="Your account has no access to these pages."
        action={{ href: homeFor(session.user.role), label: 'Go to your dashboard' }}
      />
    )
  }

  const { access } = session
  const first = access.crms[0]
  if (!first) {
    return (
      <Notice
        title="No CRM is switched on"
        description="Neither the Mortgage CRM nor the Realtor CRM is active for this organization. Contact support to turn one on."
      />
    )
  }

  const { crm } = splitCrmPath(pathname)
  if (crm && !access.crms.includes(crm)) {
    return (
      <Notice
        title={`${crmOption(crm).label} is not available`}
        description="This organization does not have that CRM switched on."
        action={{ href: crmPath(first, TEAM_ADMIN_HOME), label: `Open the ${crmOption(first).label}` }}
      />
    )
  }

  const match = findNavMatch(pathname)
  if (match && !isItemAccessible(match.item, access)) {
    return (
      <Notice
        title="You do not have access to this page"
        description={`${match.item.label} needs a permission or module that your role or organization does not have.`}
        action={{ href: crmPath(crm ?? first, TEAM_ADMIN_HOME), label: 'Back to the dashboard' }}
      />
    )
  }

  return <>{children}</>
}
