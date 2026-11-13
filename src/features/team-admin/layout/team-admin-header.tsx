'use client'

import { ChevronDownIcon, CircleHelpIcon } from 'lucide-react'
import Link from 'next/link'
import { ModeToggle } from '@/components/mode-toggle'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { AccountMenu, UserBadge } from '@/features/auth/account-menu'
import { NotificationsMenu } from '@/features/notifications/notifications-menu'
import { isItemAccessible } from '@/features/team-admin/navigation/nav-config'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { supportSection } from '@/features/team-admin/navigation/sections/support'
import { useTeamAdminCrm, useTeamAdminSession } from '@/features/team-admin/session/use-team-admin-session'
import { cn } from '@/lib/utils'

/** Rounded squares: a soft tint with a blue icon, in both themes. */
const ICON_BUTTON =
  'size-10 rounded-xl border-transparent bg-muted text-primary hover:bg-accent hover:text-accent-foreground aria-expanded:bg-accent aria-expanded:text-accent-foreground'

const SUPPORT = supportSection.items[0]

/** Top bar: sidebar toggle (small screens), the area and organization, then theme, notifications, help and the account menu. */
export function TeamAdminHeader() {
  const session = useTeamAdminSession()
  const access = session.status === 'ready' ? session.access : null
  const crm = useTeamAdminCrm(access)
  const showHelp = crm && access && isItemAccessible(SUPPORT, access)

  return (
    <header className="bg-card/95 supports-backdrop-filter:bg-card/80 border-border sticky top-0 z-10 flex h-16 shrink-0 items-center gap-3 border-b px-4 backdrop-blur">
      {/* Opens the drawer on small screens; on larger ones the round button on the sidebar collapses it. */}
      <SidebarTrigger className="-ml-1 md:hidden" />
      <div className="flex min-w-0 flex-1 items-center gap-2 md:pl-6">
        <Badge variant="secondary">Team Admin</Badge>
        {session.status === 'ready' && (
          <span className="text-muted-foreground truncate text-sm">{session.tenantName}</span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <ModeToggle className={ICON_BUTTON} />
        <NotificationsMenu className={ICON_BUTTON} />
        {showHelp && (
          <Link
            href={crmPath(crm, SUPPORT.href)}
            aria-label="Help and support"
            title="Help and support"
            className={cn(buttonVariants({ variant: 'outline', size: 'icon' }), ICON_BUTTON)}
          >
            <CircleHelpIcon />
          </Link>
        )}
        <AccountMenu
          trigger={<Button variant="ghost" className="h-12 gap-3 rounded-xl px-2" />}
          side="bottom"
        >
          <UserBadge />
          <ChevronDownIcon className="text-muted-foreground size-4" aria-hidden />
        </AccountMenu>
      </div>
    </header>
  )
}
