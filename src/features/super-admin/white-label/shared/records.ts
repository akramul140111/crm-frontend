import type { CrmModule } from '@/lib/crm-module'
import type { Plan } from '@/mocks/commercial/types'
import type { Partner, SubTenant } from '@/mocks/white-label/types'

/** An id that no record has: `<prefix>_<m or r>_<n>`, counting on from the highest one of the product. */
function nextId(prefix: string, crm: CrmModule, existingIds: readonly string[]): string {
  const start = `${prefix}_${crm[0]}_`
  const highest = existingIds.reduce((max, id) => {
    if (!id.startsWith(start)) return max
    const n = Number(id.slice(start.length))
    return Number.isInteger(n) ? Math.max(max, n) : max
  }, 0)
  return `${start}${highest + 1}`
}

export const nextPartnerId = (crm: CrmModule, existingIds: readonly string[]) =>
  nextId('partner', crm, existingIds)
export const nextSubTenantId = (crm: CrmModule, existingIds: readonly string[]) =>
  nextId('sub', crm, existingIds)
export const nextNoteId = (applicationId: string, noteIds: readonly string[]) => {
  const highest = noteIds.reduce((max, id) => {
    const n = Number(id.split('_note_')[1])
    return Number.isInteger(n) ? Math.max(max, n) : max
  }, 0)
  return `${applicationId}_note_${highest + 1}`
}

export const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '')

/** True when two names are the same ignoring case and surrounding space. */
export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** The name of a plan, or its id when it is gone. */
export const planName = (plans: readonly Plan[], planId: string | null | undefined) =>
  planId ? (plans.find((p) => p.id === planId)?.name ?? planId) : 'None'

/** The name of a partner, or its id when it is gone. */
export const partnerName = (partners: readonly Partner[], partnerId: string | null | undefined) =>
  partnerId ? (partners.find((p) => p.id === partnerId)?.name ?? partnerId) : 'The platform'

/** The platform tiers of a CRM that a partner's default package can be made from: the active plans with no owner. */
export const platformTiers = (plans: readonly Plan[]) =>
  plans.filter((p) => p.resellerId === null && p.status === 'ACTIVE')

/**
 * The plans a partner can put a sub-tenant on: the active platform tiers of its CRM and its own package. A
 * package of another partner is never offered.
 */
export const plansForPartner = (plans: readonly Plan[], partnerId: string) =>
  plans.filter((p) => p.status === 'ACTIVE' && (p.resellerId === null || p.resellerId === partnerId))

/** The sub-tenants of a partner. */
export const subTenantsOf = (subTenants: readonly SubTenant[], partnerId: string) =>
  subTenants.filter((s) => s.partnerId === partnerId)
