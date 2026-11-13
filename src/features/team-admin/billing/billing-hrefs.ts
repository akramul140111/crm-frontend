import type { ModuleGroup } from '@/features/team-admin/billing/billing-model'
import { crmPath } from '@/features/team-admin/navigation/paths'
import type { CrmModule } from '@/lib/crm-module'

export type PlanTab = 'plan' | 'seats' | 'modules' | 'requests'

/** Plan, Seats & Modules, opened on a tab (and, in Modules, on one of its three lists). */
export function planPageHref(crm: CrmModule, tab?: PlanTab, group?: ModuleGroup) {
  const query = new URLSearchParams()
  if (tab) query.set('tab', tab)
  if (group) query.set('group', group.toLowerCase())
  const text = query.toString()
  return crmPath(crm, `/team-admin/plan-seats-modules${text ? `?${text}` : ''}`)
}

/** A module's own page, `/team-admin/<crm>/plan-seats-modules/modules/<id>`. */
export const moduleHref = (crm: CrmModule, moduleId: string) =>
  crmPath(crm, `/team-admin/plan-seats-modules/modules/${moduleId}`)
