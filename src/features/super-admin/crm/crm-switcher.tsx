'use client'

import { ChevronsUpDownIcon } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@/components/ui/sidebar'
import { CRM_OPTIONS, crmOption, isSelectable, moduleStatus } from '@/features/super-admin/crm/crm-options'
import { SUPER_ADMIN_HOME, crmPath, splitCrmPath } from '@/features/super-admin/navigation/paths'
import { useCurrentCrm } from '@/features/super-admin/crm/use-current-crm'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { isCrmModule, type CrmModule } from '@/lib/crm-module'
import { setCrm } from '@/redux/workspace/workspace-slice'

/**
 * Switches the CRM (Mortgage CRM or Realtor CRM) the Super Admin is working in. Each CRM has its own
 * URLs, so choosing one goes to that CRM's dashboard. Suspended CRMs can't be picked.
 */
export function CrmSwitcher() {
  const crm = useCurrentCrm()
  const stored = useAppSelector((state) => state.workspace.crm)
  const urlCrm = splitCrmPath(usePathname()).crm
  const dispatch = useAppDispatch()
  const router = useRouter()
  const { isMobile, setOpenMobile } = useSidebar()
  const current = crmOption(crm)

  // Keep the stored choice in step with the URL, for anything that reads it without the path.
  useEffect(() => {
    if (urlCrm && urlCrm !== stored) dispatch(setCrm(urlCrm))
  }, [urlCrm, stored, dispatch])

  // The URL is the source of truth: go to the other CRM and the effect above stores it once there.
  const choose = (value: CrmModule) => {
    if (value === crm) return
    router.push(crmPath(value, SUPER_ADMIN_HOME))
    setOpenMobile(false)
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                aria-label={`Current CRM: ${current.label}. Switch CRM`}
                className="border-sidebar-border bg-sidebar-accent hover:bg-sidebar-accent/70 data-popup-open:bg-sidebar-accent/70 h-14 rounded-xl border px-3 transition-colors group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:px-0"
              />
            }
          >
            <span className="bg-sidebar-primary text-sidebar-primary-foreground grid size-9 shrink-0 place-items-center rounded-lg group-data-[collapsible=icon]:size-8">
              <current.icon className="size-5" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
              <span className="text-sidebar-foreground/60 text-xs">Current CRM</span>
              <span className="truncate text-base font-semibold">{current.label}</span>
            </span>
            <ChevronsUpDownIcon className="text-sidebar-foreground/60 size-4 shrink-0" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="bg-sidebar text-sidebar-foreground ring-sidebar-border min-w-72 rounded-2xl p-2 shadow-xl backdrop-blur-xl"
            align="start"
            side={isMobile ? 'bottom' : 'right'}
            sideOffset={isMobile ? 8 : 14}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="text-sidebar-foreground/60 px-2 pt-1 pb-2 text-xs font-medium tracking-wide uppercase">
                Switch CRM
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuRadioGroup
              value={crm}
              onValueChange={(value) => {
                if (isCrmModule(value)) choose(value)
              }}
              className="flex flex-col gap-1"
            >
              {CRM_OPTIONS.map((option) => {
                const status = moduleStatus(option.moduleId)
                return (
                  <DropdownMenuRadioItem
                    key={option.value}
                    value={option.value}
                    closeOnClick
                    disabled={!isSelectable(option)}
                    className="group/crm focus:bg-sidebar-accent/70 data-checked:bg-sidebar-accent [&_[data-slot=dropdown-menu-radio-item-indicator]]:text-sidebar-primary cursor-pointer gap-3 rounded-xl py-2.5 pr-10 pl-2.5 transition-colors [&_[data-slot=dropdown-menu-radio-item-indicator]_svg]:size-5"
                  >
                    <span className="bg-sidebar-accent text-sidebar-foreground group-data-checked/crm:bg-sidebar-primary group-data-checked/crm:text-sidebar-primary-foreground grid size-10 shrink-0 place-items-center rounded-lg transition-colors">
                      <option.icon className="size-5" aria-hidden />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5 leading-tight">
                      <span className="text-sm font-semibold">{option.label}</span>
                      <span className="text-sidebar-foreground/70 text-xs">{option.description}</span>
                    </span>
                    {status !== 'ACTIVE' && (
                      <Badge variant={status === 'SUSPENDED' ? 'destructive' : 'secondary'}>
                        {status === 'TRIAL' ? 'Trial' : 'Suspended'}
                      </Badge>
                    )}
                  </DropdownMenuRadioItem>
                )
              })}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
