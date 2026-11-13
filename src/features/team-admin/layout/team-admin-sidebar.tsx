'use client'

import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, type ComponentProps } from 'react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '@/components/ui/sidebar'
import {
  ActiveDot,
  BRANCH,
  CollapseButton,
  Monogram,
  Wordmark,
} from '@/features/super-admin/layout/super-admin-sidebar'
import {
  findNavMatch,
  isActivePath,
  teamAdminHomeFor,
  teamAdminNavFor,
} from '@/features/team-admin/navigation/nav-config'
import { TEAM_ADMIN_HOME, crmPath } from '@/features/team-admin/navigation/paths'
import type { TeamAdminNavGroup } from '@/features/team-admin/navigation/types'
import { useTeamAdminCrm, useTeamAdminSession } from '@/features/team-admin/session/use-team-admin-session'
import type { CrmModule } from '@/lib/crm-module'
import { cn } from '@/lib/utils'

/** One section in the icon bar: its icon, and a flyout with its pages on hover or click. */
function RailGroup({
  group,
  crm,
  pathname,
  active,
}: {
  group: TeamAdminNavGroup
  crm: CrmModule
  pathname: string
  active: boolean
}) {
  return (
    <SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger
          openOnHover
          render={
            <SidebarMenuButton
              aria-label={group.label}
              data-active={active || undefined}
              className="text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground data-active:bg-sidebar-accent data-active:text-sidebar-foreground mx-auto size-10 rounded-md transition-colors"
            />
          }
        >
          <group.icon className="size-5" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="right"
          align="start"
          sideOffset={14}
          className="bg-sidebar text-sidebar-foreground ring-sidebar-border w-auto min-w-52 rounded-2xl p-2 shadow-xl"
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel className="bg-foreground text-background mb-1.5 w-fit rounded-lg px-2.5 py-1 text-xs font-medium">
              {group.label}
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <div className="ml-3 flex flex-col gap-1 pl-3.5">
            {group.items.map((item) => {
              const current = isActivePath(pathname, item.href)
              return (
                <div key={item.href} className={cn(BRANCH, current && 'after:bg-sidebar-primary')}>
                  {current && <ActiveDot />}
                  <DropdownMenuItem
                    render={
                      <Link href={crmPath(crm, item.href)} aria-current={current ? 'page' : undefined} />
                    }
                    className={cn(
                      'text-sidebar-foreground/75 focus:bg-sidebar-accent focus:text-sidebar-accent-foreground justify-between rounded-xl px-3 py-2 transition-colors',
                      current && 'bg-sidebar-accent text-sidebar-accent-foreground font-medium',
                    )}
                  >
                    {item.label}
                    {current && <ChevronRightIcon className="size-4" aria-hidden />}
                  </DropdownMenuItem>
                </div>
              )
            })}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  )
}

/** Placeholder rows while the session loads, so the panel does not jump when the sections arrive. */
function LoadingRows() {
  return (
    <div role="status" aria-label="Loading navigation" className="flex flex-col gap-1">
      {Array.from({ length: 6 }, (_, i) => (
        <SidebarMenuSkeleton key={i} showIcon />
      ))}
    </div>
  )
}

/**
 * The Team Admin sidebar. It looks and behaves like the Super Admin's: logo and a round collapse button, the CRM, then a
 * Dashboard row and one row per section that opens to its pages on a tree line (an accordion), an icon bar with flyouts when
 * collapsed, and a drawer on small screens. What it lists comes from `teamAdminNavFor(crm, access)`: the CRM in the URL, the
 * permissions of the signed-in role and the modules of the signed-in tenant. A section with nothing to show is left out.
 */
export function TeamAdminSidebar({ className, ...props }: ComponentProps<typeof Sidebar>) {
  const pathname = usePathname()
  const session = useTeamAdminSession()
  const access = session.status === 'ready' ? session.access : null
  const crm = useTeamAdminCrm(access)
  const { state, isMobile, setOpenMobile, toggleSidebar } = useSidebar()
  const iconRail = state === 'collapsed' && !isMobile
  const groups = crm && access ? teamAdminNavFor(crm, access) : []
  const home = crm && access ? teamAdminHomeFor(crm, access) : null
  const match = findNavMatch(pathname)
  const activeGroupId = match?.group?.id
  const homeActive = match?.group === null
  // The user's last click on a section row. It counts only on the page it was made on, so moving to
  // another page goes back to opening the section that page belongs to.
  const [choice, setChoice] = useState<{ path: string; id: string | null } | null>(null)
  const openId = choice?.path === pathname ? choice.id : (activeGroupId ?? groups[0]?.id ?? null)
  const closeDrawer = () => setOpenMobile(false)

  return (
    <Sidebar
      variant="sidebar"
      collapsible="icon"
      aria-label="Team Admin navigation"
      className={cn('border-sidebar-border **:data-[slot=sidebar-inner]:shadow-sm', className)}
      {...props}
    >
      <SidebarHeader className="relative gap-4 px-0 pt-0 pb-3 group-data-[collapsible=icon]:p-1.5">
        <Link
          href={crm ? crmPath(crm, TEAM_ADMIN_HOME) : TEAM_ADMIN_HOME}
          onClick={closeDrawer}
          aria-label="Leadgenerator CRM, Team Admin dashboard"
          className={cn(
            'focus-visible:ring-sidebar-ring flex items-center outline-none focus-visible:ring-2',
            iconRail
              ? 'mx-auto mt-1.5 w-fit rounded-xl'
              : 'border-sidebar-border h-16 w-full justify-center border-b px-4',
          )}
        >
          {iconRail ? <Monogram /> : <Wordmark />}
        </Link>
        {!isMobile && <CollapseButton collapsed={iconRail} onClick={toggleSidebar} />}
      </SidebarHeader>

      <SidebarContent className="p-3 pt-1 group-data-[collapsible=icon]:overflow-auto group-data-[collapsible=icon]:p-1.5">
        {session.status === 'loading' && <LoadingRows />}
        {session.status === 'ready' && !crm && (
          <p
            role="status"
            className="text-sidebar-foreground/70 px-3 py-2 text-sm group-data-[collapsible=icon]:hidden"
          >
            No CRM is switched on for this account.
          </p>
        )}
        <SidebarMenu className="gap-1">
          {crm && home && (
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={homeActive}
                tooltip={home.label}
                render={
                  <Link
                    href={crmPath(crm, home.href)}
                    aria-current={homeActive ? 'page' : undefined}
                    onClick={closeDrawer}
                  />
                }
                className="text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground data-active:bg-sidebar-accent data-active:text-sidebar-foreground h-auto gap-3 rounded-xl px-3 py-2.5 text-sm font-medium group-data-[collapsible=icon]:mx-auto group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:rounded-md group-data-[collapsible=icon]:p-0! data-active:font-semibold"
              >
                <home.icon className="size-5 shrink-0" aria-hidden />
                <span>{home.label}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {crm &&
            groups.map((group) => {
              const isActiveGroup = group.id === activeGroupId
              if (iconRail) {
                return (
                  <RailGroup
                    key={group.id}
                    group={group}
                    crm={crm}
                    pathname={pathname}
                    active={isActiveGroup}
                  />
                )
              }
              const open = group.id === openId
              return (
                <SidebarMenuItem key={group.id}>
                  <Collapsible
                    open={open}
                    onOpenChange={(next) => setChoice({ path: pathname, id: next ? group.id : null })}
                  >
                    <CollapsibleTrigger
                      data-active={isActiveGroup || undefined}
                      className={cn(
                        'text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-sidebar-ring flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors outline-none focus-visible:ring-2',
                        (open || isActiveGroup) && 'bg-sidebar-accent text-sidebar-foreground font-semibold',
                      )}
                    >
                      <group.icon
                        className={cn(
                          'size-5 shrink-0',
                          isActiveGroup ? 'text-sidebar-foreground' : 'text-sidebar-foreground/60',
                        )}
                        aria-hidden
                      />
                      <span className="flex-1 leading-tight">{group.label}</span>
                      <ChevronDownIcon
                        className={cn(
                          'text-sidebar-foreground/60 size-4 shrink-0 transition-transform',
                          open && 'rotate-180',
                        )}
                        aria-hidden
                      />
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub className="mt-1 mb-2 border-l-0 pl-5">
                        {group.items.map((item) => {
                          const current = isActivePath(pathname, item.href)
                          return (
                            <SidebarMenuSubItem
                              key={item.href}
                              className={cn(BRANCH, current && 'after:bg-sidebar-primary')}
                            >
                              {current && <ActiveDot />}
                              <SidebarMenuSubButton
                                isActive={current}
                                className="text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground h-auto min-h-9 translate-x-0 justify-between rounded-lg px-3 py-1.5 text-sm transition-colors data-active:font-medium [&>span:last-child]:whitespace-normal"
                                render={
                                  <Link
                                    href={crmPath(crm, item.href)}
                                    aria-current={current ? 'page' : undefined}
                                    onClick={closeDrawer}
                                  />
                                }
                              >
                                <span>{item.label}</span>
                                {current && <ChevronRightIcon className="size-4 shrink-0" aria-hidden />}
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          )
                        })}
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </Collapsible>
                </SidebarMenuItem>
              )
            })}
        </SidebarMenu>
      </SidebarContent>
    </Sidebar>
  )
}
