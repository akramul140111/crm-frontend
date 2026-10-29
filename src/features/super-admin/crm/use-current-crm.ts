'use client'

import { usePathname } from 'next/navigation'
import { splitCrmPath } from '@/features/super-admin/navigation/paths'
import { useAppSelector } from '@/redux/hooks'
import type { CrmModule } from '@/lib/crm-module'

/**
 * The CRM the Super Admin is in. The URL decides (`/super-admin/realtor/...`), so a refresh or a shared
 * link stays in the same CRM; the stored choice is only the fallback for a path without one.
 */
export function useCurrentCrm(): CrmModule {
  const pathname = usePathname()
  const stored = useAppSelector((state) => state.workspace.crm)
  return splitCrmPath(pathname).crm ?? stored
}
