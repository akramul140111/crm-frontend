import type { Crumb } from '@/components/admin/page-header'
import { SUPER_ADMIN_HOME, crmPath } from '@/features/super-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'

/** Breadcrumbs for a page of the Commercial Management section. */
export function commercialCrumbs(crm: CrmModule, page: string): Crumb[] {
  return [
    { label: 'Super Admin', href: crmPath(crm, SUPER_ADMIN_HOME) },
    { label: 'Commercial Management' },
    { label: page },
  ]
}
