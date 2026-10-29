import { users } from '@/mocks/modules/users-roles-permissions'
import type { LoginAsSession } from '@/mocks/platform-control/types'
import type { Partner } from '@/mocks/white-label/types'
import type { ImpersonationSession } from '@/redux/impersonation/impersonation-slice'

/** The person at a partner a Super Admin acts as: its white-label admin on record, or its contact person. */
export interface PartnerTarget {
  id: string
  name: string
}

export function partnerTarget(partner: Pick<Partner, 'id' | 'contactName' | 'name'>): PartnerTarget {
  const admin = users.find(
    (u) => u.resellerId === partner.id && u.roleId === 'role_white_label_admin' && u.status === 'ACTIVE',
  )
  if (admin) return { id: admin.id, name: admin.fullName }
  return { id: `${partner.id}_contact`, name: partner.contactName || partner.name }
}

/**
 * Why a Super Admin cannot impersonate a partner now, or null. Impersonation never widens access: only a signed-in Super
 * Admin may start it, only for a live (active) partner, and only one session at a time, so it is never unclear who the
 * Super Admin is acting as.
 */
export function partnerImpersonationProblem(input: {
  partner: Pick<Partner, 'name' | 'status'>
  isSuperAdmin: boolean
  active: Pick<ImpersonationSession, 'subjectName'> | null
}): string | null {
  const { partner, isSuperAdmin, active } = input
  if (!isSuperAdmin) return 'Only a Super Admin can log in as a partner.'
  if (active) return `You are already impersonating ${active.subjectName}. Exit that session first.`
  if (partner.status === 'PENDING')
    return `${partner.name} is not activated yet, so there is no account to enter.`
  if (partner.status === 'SUSPENDED')
    return `${partner.name} is suspended. Reactivate it before logging in as the partner.`
  return null
}

/** The next free id of a Login As record started from a partner: `login_as_<m or r>_<n>`. */
export function nextPartnerSessionId(crm: Partner['crm'], existingIds: readonly string[]): string {
  const prefix = `login_as_${crm[0]}_`
  const highest = existingIds.reduce((max, id) => {
    if (!id.startsWith(prefix)) return max
    const n = Number(id.slice(prefix.length))
    return Number.isInteger(n) ? Math.max(max, n) : max
  }, 0)
  return `${prefix}${highest + 1}`
}

/** The Login As record and the mock session that confirming starts, for one partner. */
export function startPartnerSession(input: {
  partner: Partner
  existingIds: readonly string[]
  adminUserId: string
  returnTo: string
  at: string
}): { record: LoginAsSession; session: ImpersonationSession } {
  const { partner, existingIds, adminUserId, returnTo, at } = input
  const target = partnerTarget(partner)
  const id = nextPartnerSessionId(partner.crm, existingIds)
  return {
    record: {
      id,
      crm: partner.crm,
      adminUserId,
      targetUserId: target.id,
      targetName: target.name,
      // A partner is not a tenant: the record keeps the partner id here and names the partner in the reason.
      targetTenantId: partner.id,
      supportTicketId: null,
      reason: `Impersonating the partner ${partner.name} (${partner.id})`,
      startedAt: at,
      endedAt: null,
      status: 'ACTIVE',
      ipAddress: '192.0.2.1',
      actionsPerformed: 0,
      endedByUserId: null,
    },
    session: {
      loginAsSessionId: id,
      kind: 'PARTNER',
      crm: partner.crm,
      subjectId: partner.id,
      subjectName: partner.name,
      targetName: target.name,
      adminUserId,
      startedAt: at,
      returnTo,
    },
  }
}
