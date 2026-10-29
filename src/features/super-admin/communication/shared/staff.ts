import { crmsOfLicense } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import type { Contact, CrmCommunicationData, TeamInbox } from '@/mocks/communication/types'
import { users } from '@/mocks/modules/users-roles-permissions'

export interface StaffOption {
  value: string
  label: string
}

const toOption = (user: (typeof users)[number]): StaffOption => ({ value: user.id, label: user.fullName })

/** Active staff of a tenant who work in this CRM: the people a conversation or follow-up of that tenant can go to. */
export function staffOfTenant(tenantId: string, crm: CrmModule): StaffOption[] {
  return users
    .filter(
      (u) => u.tenantId === tenantId && u.status === 'ACTIVE' && crmsOfLicense(u.licenseType).includes(crm),
    )
    .map(toOption)
}

/** Every active staff member working in this CRM, for filters. */
export function staffOfCrm(crm: CrmModule, tenantIds: readonly string[]): StaffOption[] {
  return users
    .filter(
      (u) =>
        u.tenantId !== null &&
        tenantIds.includes(u.tenantId) &&
        u.status === 'ACTIVE' &&
        crmsOfLicense(u.licenseType).includes(crm),
    )
    .map(toOption)
}

/** The people a conversation can be assigned to: the members of its team inbox, or else the staff of the contact's tenant. */
export function assigneeOptions(
  data: Pick<CrmCommunicationData, 'contacts' | 'inboxes'>,
  crm: CrmModule,
  conversation: { contactId: string; inboxId: string | null },
): StaffOption[] {
  const inbox: TeamInbox | undefined = data.inboxes.find((i) => i.id === conversation.inboxId)
  const contact: Contact | undefined = data.contacts.find((c) => c.id === conversation.contactId)
  if (inbox)
    return users.filter((u) => inbox.memberUserIds.includes(u.id) && u.status === 'ACTIVE').map(toOption)
  return contact ? staffOfTenant(contact.tenantId, crm) : []
}

/** Name of a staff member, or "Unassigned" for none. */
export function staffName(userId: string | null | undefined): string {
  if (!userId) return 'Unassigned'
  return users.find((u) => u.id === userId)?.fullName ?? userId
}
