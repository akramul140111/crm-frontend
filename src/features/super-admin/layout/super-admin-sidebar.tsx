'use client'

import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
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
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { CrmSwitcher } from '@/features/super-admin/crm/crm-switcher'
import { findNavMatch, isActivePath, navForCrm } from '@/features/super-admin/navigation/nav-config'
import { SUPER_ADMIN_HOME, crmPath } from '@/features/super-admin/navigation/paths'
import type { NavGroup } from '@/features/super-admin/navigation/types'
import type { CrmModule } from '@/lib/crm-module'
import { useCurrentCrm } from '@/features/super-admin/crm/use-current-crm'
import { cn } from '@/lib/utils'

/** The tree: a vertical line down the left and a short branch to every page. The last branch ends the line. */
export const BRANCH =
  'relative before:absolute before:-top-0.5 before:-bottom-0.5 before:-left-3 before:w-px before:bg-sidebar-foreground/25 after:absolute after:top-1/2 after:-left-3 after:h-px after:w-3 after:bg-sidebar-foreground/25 last:before:bottom-1/2'

/** The product name set as a logo: a bold word, and "CRM" on an accent chip. */
export function Wordmark() {
  return (
    <span data-slot="sidebar-wordmark" className="flex items-center gap-2 leading-none">
      <span className="font-heading text-sidebar-foreground text-xl font-bold tracking-tight">
        Leadgenerator
      </span>
      <span className="bg-sidebar-primary text-sidebar-primary-foreground rounded-md px-1.5 py-1 text-xs font-bold tracking-wider">
        CRM
      </span>
    </span>
  )
}

/** The wordmark's first letter, for the icon bar, which is too narrow for the whole name. */
export function Monogram() {
  return (
    <span
      aria-hidden
      data-slot="sidebar-monogram"
      className="font-heading bg-sidebar-foreground text-sidebar grid size-9 place-items-center rounded-xl text-lg font-bold"
    >
      L
    </span>
  )
}

/** The dot on the tree line at the current page, with the branch to it in the accent colour. */
export function ActiveDot() {
  return (
    <span
      aria-hidden
      data-slot="sidebar-active-dot"
      className="bg-sidebar-primary ring-sidebar-primary/25 absolute top-1/2 -left-3 z-10 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4"
    />
  )
}

/** The round chevron button on the panel's edge that collapses the sidebar to icons, and back. */
export function CollapseButton({ collapsed, onClick }: { collapsed: boolean; onClick: () => void }) {
  const Icon = collapsed ? ChevronRightIcon : ChevronLeftIcon
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      className={cn(
        'group/collapse border-sidebar-border bg-sidebar-accent text-sidebar-foreground focus-visible:ring-sidebar-ring absolute top-3.5 -right-4.5 z-20 grid size-9 cursor-pointer place-items-center rounded-full border shadow-sm outline-none group-data-[collapsible=icon]:top-5 focus-visible:ring-2',
        // Hover: fills with the accent colour, grows a little and lifts, over 300ms; pressing shrinks it.
        'transition-[transform,background-color,color,border-color,box-shadow] duration-300 ease-out',
        'hover:border-sidebar-primary hover:bg-sidebar-primary hover:text-sidebar-primary-foreground hover:scale-110 hover:shadow-md active:scale-95 motion-reduce:transition-none motion-reduce:hover:scale-100',
      )}
    >
      <Icon
        className={cn(
          'size-5 transition-transform duration-300 ease-out motion-reduce:transition-none',
          // The arrow nudges the way it will move the panel.
          collapsed ? 'group-hover/collapse:translate-x-0.5' : 'group-hover/collapse:-translate-x-0.5',
        )}
        aria-hidden
      />
    </button>
  )
}

/** One section in the icon bar: its icon, and a flyout with its pages on hover or click. */
function RailGroup({
  group,
  crm,
  pathname,
  active,
}: {
  group: NavGroup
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

/**
 * The Super Admin sidebar, a flat panel flush with the left, top and bottom edges: the logo and a round collapse button, the CRM
 * selector, then one row per section (icon, name, chevron) that opens to its pages on a tree line. The
 * sections work as an accordion: opening one closes the others. The current page's section opens by
 * default and the current page sits on a highlighted pill. Collapsed, it is an icon bar where each icon
 * opens a flyout with that section's pages. A drawer on small screens.
 */
export function SuperAdminSidebar({ className, ...props }: ComponentProps<typeof Sidebar>) {
  const pathname = usePathname()
  const crm = useCurrentCrm()
  const { state, isMobile, setOpenMobile, toggleSidebar } = useSidebar()
  const iconRail = state === 'collapsed' && !isMobile
  const groups = navForCrm(crm)
  const activeGroupId = findNavMatch(pathname)?.group.id
  // The user's last click on a section row. It counts only on the page it was made on, so moving to
  // another page (a link, the search) goes back to opening the section that page belongs to.
  const [choice, setChoice] = useState<{ path: string; id: string | null } | null>(null)
  // An accordion: at most one section is open. By default it is the current page's, or the first.
  const openId = choice?.path === pathname ? choice.id : (activeGroupId ?? groups[0]?.id ?? null)
  const closeDrawer = () => setOpenMobile(false)

  return (
    <Sidebar
      variant="sidebar"
      collapsible="icon"
      className={cn('border-sidebar-border **:data-[slot=sidebar-inner]:shadow-sm', className)}
      {...props}
    >
      <SidebarHeader className="relative gap-4 px-0 pt-0 pb-3 group-data-[collapsible=icon]:p-1.5">
        <Link
          href={crmPath(crm, SUPER_ADMIN_HOME)}
          onClick={closeDrawer}
          aria-label="Leadgenerator CRM, Super Admin dashboard"
          className={cn(
            'focus-visible:ring-sidebar-ring flex items-center outline-none focus-visible:ring-2',
            // Expanded, the name is centred in a bar as tall as the page header, with a straight line under it that
            // runs the full width of the sidebar and lines up with the page header's own line. No rounded corners.
            iconRail
              ? 'mx-auto mt-1.5 w-fit rounded-xl'
              : 'border-sidebar-border h-16 w-full justify-center border-b px-4',
          )}
        >
          {iconRail ? <Monogram /> : <Wordmark />}
        </Link>
        {!isMobile && <CollapseButton collapsed={iconRail} onClick={toggleSidebar} />}
        <div className="px-4 group-data-[collapsible=icon]:px-0">
          <CrmSwitcher />
        </div>
      </SidebarHeader>

      <SidebarContent className="p-3 pt-1 group-data-[collapsible=icon]:overflow-auto group-data-[collapsible=icon]:p-1.5">
        <SidebarMenu className="gap-1">
          {groups.map((group) => {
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
