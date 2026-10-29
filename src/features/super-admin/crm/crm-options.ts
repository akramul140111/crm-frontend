import { HouseIcon, LandmarkIcon, type LucideIcon } from 'lucide-react'
import modules from '@/mocks/01-platform-administration/modules.json'
import type { CrmModule } from '@/lib/crm-module'

/**
 * The CRMs a Super Admin can switch between. Availability comes from the global module catalog
 * (src/mocks/01-platform-administration/modules.json): the Super Admin toggles each CRM as
 * active, trial or suspended (features PDF, 1.2 Tier A).
 */
export type ModuleStatus = 'ACTIVE' | 'TRIAL' | 'SUSPENDED'

export interface CrmOption {
  value: CrmModule
  label: string
  description: string
  icon: LucideIcon
  moduleId: string
}

export const CRM_OPTIONS: readonly CrmOption[] = [
  {
    value: 'mortgage',
    label: 'Mortgage CRM',
    description: 'Loans, processing and underwriting',
    icon: LandmarkIcon,
    moduleId: 'module_mortgage_crm',
  },
  {
    value: 'realtor',
    label: 'Realtor CRM',
    description: 'Listings, buyers and sellers',
    icon: HouseIcon,
    moduleId: 'module_realtor_crm',
  },
]

export function crmOption(crm: CrmModule): CrmOption {
  return CRM_OPTIONS.find((o) => o.value === crm) ?? CRM_OPTIONS[0]
}

/** Global status of a CRM module. Unknown modules count as suspended, so they can't be selected. */
export function moduleStatus(moduleId: string): ModuleStatus {
  const status = modules.find((m) => m.id === moduleId)?.globalStatus
  return status === 'ACTIVE' || status === 'TRIAL' ? status : 'SUSPENDED'
}

export const isSelectable = (option: CrmOption) => moduleStatus(option.moduleId) !== 'SUSPENDED'
