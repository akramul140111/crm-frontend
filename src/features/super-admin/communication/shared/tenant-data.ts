import type { CrmCommunicationData } from '@/mocks/communication/types'

/**
 * One organization's share of a CRM's communication data. A contact belongs to one organization, and every conversation,
 * message, call, follow-up, consent record, do-not-call entry, suppression, activity and delivery event hangs off a
 * contact, so each is kept only when its contact is the organization's. Team inboxes carry their own organization.
 * Templates, sequences, campaigns, playbooks and settings are the CRM's own and are kept whole.
 */
export function dataOfTenant(data: CrmCommunicationData, tenantId: string): CrmCommunicationData {
  const contacts = data.contacts.filter((c) => c.tenantId === tenantId)
  const mine = new Set(contacts.map((c) => c.id))
  const conversations = data.conversations.filter((c) => mine.has(c.contactId))
  const conversationIds = new Set(conversations.map((c) => c.id))
  const ofContact = <T extends { contactId: string }>(list: readonly T[]) =>
    list.filter((item) => mine.has(item.contactId))
  return {
    ...data,
    contacts,
    inboxes: data.inboxes.filter((i) => i.tenantId === tenantId),
    conversations,
    messages: data.messages.filter((m) => conversationIds.has(m.conversationId)),
    calls: ofContact(data.calls),
    followUps: ofContact(data.followUps),
    consentEvents: ofContact(data.consentEvents),
    consentRequests: ofContact(data.consentRequests),
    dncEntries: ofContact(data.dncEntries),
    suppressions: ofContact(data.suppressions),
    activity: ofContact(data.activity),
    deliveryLogs: ofContact(data.deliveryLogs),
  }
}
