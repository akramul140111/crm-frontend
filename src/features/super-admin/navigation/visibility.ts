import type { NavItem, NavVisibility } from '@/features/super-admin/navigation/types'
import type { CrmModule } from '@/lib/crm-module'

/** Whether an item with this visibility is offered when `crm` is the selected CRM. */
export function isVisibleIn(visibility: NavVisibility, crm: CrmModule): boolean {
  switch (visibility) {
    case 'COMMON':
    case 'PRODUCT_SPECIFIC':
      return true
    case 'MORTGAGE_ONLY':
      return crm === 'mortgage'
    case 'REALTOR_ONLY':
      return crm === 'realtor'
  }
}

export const isItemInCrm = (item: NavItem, crm: CrmModule) => isVisibleIn(item.visibility, crm)

/** Whether a page's data belongs to the selected CRM, as opposed to the whole platform. */
export const isScopedToCrm = (item: NavItem) => item.visibility !== 'COMMON'
