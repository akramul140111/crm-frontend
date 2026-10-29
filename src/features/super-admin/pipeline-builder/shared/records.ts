import type { CrmModule } from '@/lib/crm-module'
import { resellers } from '@/mocks/modules/white-label-reseller'
import { tenants } from '@/mocks/modules/tenant-management'

/** A reseller's name, or "None" for a record that belongs to the platform. */
export const resellerName = (id: string | null | undefined) =>
  id ? (resellers.find((r) => r.id === id)?.name ?? id) : 'None'

/** An id that no record has: `pb_<kind>_<m or r>_<n>`, counting on from the highest one of the product. */
export function nextRecordId(kind: 'tpl' | 'pipe', crm: CrmModule, existingIds: readonly string[]): string {
  const prefix = `pb_${kind}_${crm[0]}_`
  const highest = existingIds.reduce((max, id) => {
    if (!id.startsWith(prefix)) return max
    const n = Number(id.slice(prefix.length))
    return Number.isInteger(n) ? Math.max(max, n) : max
  }, 0)
  return `${prefix}${highest + 1}`
}

/** "Name (copy)", or "Name (copy 2)" and so on when that name is taken. */
export function copyName(name: string, taken: readonly string[]): string {
  const used = new Set(taken.map((t) => t.trim().toLowerCase()))
  let candidate = `${name} (copy)`
  for (let n = 2; used.has(candidate.toLowerCase()); n += 1) candidate = `${name} (copy ${n})`
  return candidate
}

/** True when two names are the same ignoring case and surrounding space. */
export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** The customers that have this CRM, by name: the only ones a pipeline of the CRM can belong to. */
export const crmTenantOptions = (crm: CrmModule) =>
  tenants
    .filter((t) => t.verticals.includes(crm.toUpperCase()))
    .map((t) => ({ value: t.id, label: t.name }))
    .sort((a, b) => a.label.localeCompare(b.label))
