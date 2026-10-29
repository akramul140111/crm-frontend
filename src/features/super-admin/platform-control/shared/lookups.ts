import type { CrmModule } from '@/lib/crm-module'
import { tenants } from '@/mocks/modules/tenant-management'
import { roles, teams, users } from '@/mocks/modules/users-roles-permissions'

export const PLATFORM_LABEL = 'Platform'

const userMap = new Map(users.map((user) => [user.id, user]))
const roleMap = new Map(roles.map((role) => [role.id, role]))
const teamMap = new Map(teams.map((team) => [team.id, team]))
const tenantMap = new Map(tenants.map((tenant) => [tenant.id, tenant]))

export const userRecord = (id: string | null | undefined) => (id ? userMap.get(id) : undefined)
export const roleRecord = (id: string | null | undefined) => (id ? roleMap.get(id) : undefined)
export const teamRecord = (id: string | null | undefined) => (id ? teamMap.get(id) : undefined)
export const tenantRecord = (id: string | null | undefined) => (id ? tenantMap.get(id) : undefined)

/** A user's full name, or the id when the record is unknown. */
export const userName = (id: string | null | undefined) => (id ? (userMap.get(id)?.fullName ?? id) : 'None')
export const roleName = (id: string | null | undefined) => (id ? (roleMap.get(id)?.name ?? id) : 'None')
export const teamName = (id: string | null | undefined) => (id ? (teamMap.get(id)?.name ?? id) : 'None')
/** A tenant's name; a record with no tenant belongs to the platform itself. */
export const tenantName = (id: string | null | undefined) =>
  id ? (tenantMap.get(id)?.name ?? id) : PLATFORM_LABEL

/** The CRM a generated "vertical" value stands for. */
export function verticalToCrm(vertical: string): CrmModule | null {
  if (vertical === 'MORTGAGE') return 'mortgage'
  if (vertical === 'REALTOR') return 'realtor'
  return null
}

/** The CRMs a tenant has, from its verticals. A record with no tenant is platform-wide: both. */
export function crmsOfTenant(tenantId: string | null | undefined): CrmModule[] {
  const tenant = tenantRecord(tenantId)
  if (!tenant) return ['mortgage', 'realtor']
  return tenant.verticals.map(verticalToCrm).filter((crm): crm is CrmModule => crm !== null)
}

/** The CRM a user's license gives access to. Platform staff have license NONE and can work in both. */
export function crmsOfLicense(licenseType: string): CrmModule[] {
  if (licenseType === 'MORTGAGE') return ['mortgage']
  if (licenseType === 'REALTOR') return ['realtor']
  return ['mortgage', 'realtor']
}

/** The single CRM a user works in, for records (like a Login As session) that belong to one CRM. */
export function crmOfUser(userId: string): CrmModule {
  const user = userMap.get(userId)
  const crms = user ? crmsOfLicense(user.licenseType) : []
  if (crms.length === 1) return crms[0]
  const teamCrm = verticalToCrm(teamMap.get(user?.primaryTeamId ?? '')?.vertical ?? '')
  return teamCrm ?? 'mortgage'
}
