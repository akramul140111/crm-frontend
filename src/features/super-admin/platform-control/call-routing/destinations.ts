import type { Option } from '@/components/admin/filter-bar'
import { crmsOfTenant } from '@/features/super-admin/platform-control/shared/lookups'
import type { PlatformTeam, PlatformUser } from '@/features/super-admin/platform-control/users-teams/types'
import type { CrmModule } from '@/lib/crm-module'
import { tenants } from '@/mocks/modules/tenant-management'
import type { RoutingDestination } from '@/mocks/platform-control/types'

/** The default queue of each CRM, the destination of its platform-wide rule. */
export const DEFAULT_QUEUE: Record<CrmModule, RoutingDestination> = {
  mortgage: { kind: 'QUEUE', id: 'queue_mtg_default', label: 'Default mortgage queue' },
  realtor: { kind: 'QUEUE', id: 'queue_rlt_default', label: 'Default realtor queue' },
}

const KIND_PREFIX = { TEAM: 'Team', USER: 'Person', QUEUE: 'Queue' } as const

export interface DestinationOption extends Option {
  destination: RoutingDestination
}

/**
 * Where calls of a CRM can be sent: that CRM's teams, its active people, and its default queue.
 * A team or person of the other CRM is never offered.
 */
export function destinationOptions(
  crm: CrmModule,
  teams: readonly PlatformTeam[],
  users: readonly PlatformUser[],
): DestinationOption[] {
  const make = (destination: RoutingDestination): DestinationOption => ({
    value: `${destination.kind}:${destination.id}`,
    label: `${KIND_PREFIX[destination.kind]}: ${destination.label}`,
    destination,
  })
  return [
    ...teams
      .filter((team) => team.crm === crm && team.status === 'ACTIVE')
      .map((team) => make({ kind: 'TEAM', id: team.id, label: team.name })),
    make(DEFAULT_QUEUE[crm]),
    ...users
      .filter(
        (user) => user.crms.length === 1 && user.crms[0] === crm && user.status === 'ACTIVE' && user.tenantId,
      )
      .map((user) => make({ kind: 'USER', id: user.id, label: `${user.firstName} ${user.lastName}` })),
  ]
}

/** The destination a form value stands for, or undefined when it is not one of the options. */
export const destinationFromValue = (value: string, options: readonly DestinationOption[]) =>
  options.find((option) => option.value === value)?.destination

/** The people who can take an escalation: active people of the CRM, plus platform support staff. */
export function escalationOptions(crm: CrmModule, users: readonly PlatformUser[]): Option[] {
  return [
    { value: 'NONE', label: 'No escalation' },
    ...users
      .filter((user) => user.status === 'ACTIVE' && user.crms.includes(crm))
      .map((user) => ({ value: user.id, label: `${user.firstName} ${user.lastName}` })),
  ]
}

/** The tenants of a CRM that a rule can be limited to. */
export function tenantOptions(crm: CrmModule): Option[] {
  return [
    { value: 'PLATFORM', label: 'Whole platform (default)' },
    ...tenants
      .filter((tenant) => crmsOfTenant(tenant.id).includes(crm))
      .map((tenant) => ({ value: tenant.id, label: tenant.name })),
  ]
}
