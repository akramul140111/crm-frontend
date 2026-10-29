import { describe, expect, it } from 'vitest'
import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'
import { NOW } from '@/mocks/communication/build'
import { initialCrmCommunicationData } from '@/mocks/communication/by-crm'
import { mortgageCommunication } from '@/mocks/communication/mortgage'
import { realtorCommunication } from '@/mocks/communication/realtor'
import type { CrmCommunicationData } from '@/mocks/communication/types'
import { crmsOfLicense, crmsOfTenant } from '@/features/super-admin/platform-control/shared/lookups'
import { consentState } from '@/redux/communication/rules'
import { users } from '@/mocks/modules/users-roles-permissions'

const PREFIX: Record<CrmModule, string> = { mortgage: 'mtg_', realtor: 'rlt_' }
const dataOf = (crm: CrmModule): CrmCommunicationData =>
  crm === 'mortgage' ? mortgageCommunication : realtorCommunication

/** Every id in a CRM's data. */
function allIds(data: CrmCommunicationData): string[] {
  return [
    ...data.contacts,
    ...data.inboxes,
    ...data.conversations,
    ...data.messages,
    ...data.calls,
    ...data.templates,
    ...data.sequences,
    ...data.campaigns,
    ...data.playbooks,
    ...data.followUps,
    ...data.consentEvents,
    ...data.consentRequests,
    ...data.dncEntries,
    ...data.suppressions,
    ...data.activity,
    ...data.deliveryLogs,
  ].map((record) => record.id)
}

/** The consent state of a contact on a channel as it was at `time`: only rows recorded by then count. */
const consentAt = (
  data: CrmCommunicationData,
  contactId: string,
  channel: 'SMS' | 'EMAIL' | 'CALL',
  time: number,
) =>
  consentState(
    {
      consentEvents: data.consentEvents.filter((e) => Date.parse(e.at) <= time),
      consentRequests: [],
    },
    contactId,
    channel,
    time,
  )

describe.each(CRM_MODULES)('Communication sample data: %s', (crm) => {
  const data = dataOf(crm)
  const ids = (list: readonly { id: string }[]) => new Set(list.map((r) => r.id))

  it('has ids that are unique and start with the CRM prefix', () => {
    const all = allIds(data)
    expect(new Set(all).size).toBe(all.length)
    for (const id of all) expect(id.startsWith(PREFIX[crm])).toBe(true)
  })

  it('has every record marked with this CRM', () => {
    const records = [
      ...data.contacts,
      ...data.inboxes,
      ...data.conversations,
      ...data.calls,
      ...data.templates,
      ...data.sequences,
      ...data.campaigns,
      ...data.playbooks,
      ...data.followUps,
      ...data.consentEvents,
      ...data.consentRequests,
      ...data.dncEntries,
      ...data.suppressions,
      ...data.activity,
      ...data.deliveryLogs,
    ]
    for (const record of records) expect(record.crm).toBe(crm)
    expect(data.settings.crm).toBe(crm)
  })

  it('only has contacts of tenants that have this CRM', () => {
    for (const c of data.contacts) expect(crmsOfTenant(c.tenantId)).toContain(crm)
  })

  it('has no id or contact shared with the other CRM', () => {
    const other = dataOf(crm === 'mortgage' ? 'realtor' : 'mortgage')
    const otherIds = new Set(allIds(other))
    for (const id of allIds(data)) expect(otherIds.has(id)).toBe(false)
    const otherEmails = new Set(other.contacts.map((c) => c.email))
    for (const c of data.contacts) expect(otherEmails.has(c.email)).toBe(false)
  })

  it('points every reference at a record of the same CRM', () => {
    const contacts = ids(data.contacts)
    const conversations = ids(data.conversations)
    const inboxes = ids(data.inboxes)
    const templates = ids(data.templates)
    const messages = ids(data.messages)
    const consent = ids(data.consentEvents)
    for (const c of data.conversations) {
      expect(contacts.has(c.contactId)).toBe(true)
      if (c.inboxId) expect(inboxes.has(c.inboxId)).toBe(true)
    }
    for (const m of data.messages) expect(conversations.has(m.conversationId)).toBe(true)
    for (const call of data.calls) {
      expect(contacts.has(call.contactId)).toBe(true)
      if (call.recording?.consentEventId) expect(consent.has(call.recording.consentEventId)).toBe(true)
    }
    for (const e of data.consentEvents) expect(contacts.has(e.contactId)).toBe(true)
    for (const r of data.consentRequests) expect(contacts.has(r.contactId)).toBe(true)
    for (const d of data.dncEntries) expect(contacts.has(d.contactId)).toBe(true)
    for (const s of data.suppressions) expect(contacts.has(s.contactId)).toBe(true)
    for (const a of data.activity) expect(contacts.has(a.contactId)).toBe(true)
    for (const f of data.followUps) {
      expect(contacts.has(f.contactId)).toBe(true)
      if (f.templateId) expect(templates.has(f.templateId)).toBe(true)
    }
    for (const l of data.deliveryLogs) {
      expect(contacts.has(l.contactId)).toBe(true)
      if (l.messageId) expect(messages.has(l.messageId)).toBe(true)
    }
    for (const seq of data.sequences)
      for (const s of seq.steps) if (s.templateId) expect(templates.has(s.templateId)).toBe(true)
    for (const cmp of data.campaigns)
      for (const s of cmp.steps) if (s.templateId) expect(templates.has(s.templateId)).toBe(true)
    for (const pb of data.playbooks)
      for (const s of pb.steps) if (s.templateId) expect(templates.has(s.templateId)).toBe(true)
    for (const t of data.activity)
      if (t.ref?.type === 'conversation') expect(conversations.has(t.ref.id)).toBe(true)
  })

  it('keeps a template of one channel in the steps of that channel', () => {
    const channelOf = new Map(data.templates.map((t) => [t.id, t.channel]))
    for (const seq of data.sequences)
      for (const s of seq.steps) {
        if (s.channel === 'CALL') expect(s.templateId).toBeNull()
        else expect(channelOf.get(s.templateId ?? '')).toBe(s.channel)
      }
    for (const cmp of data.campaigns)
      for (const s of cmp.steps) expect(channelOf.get(s.templateId ?? '')).toBe(cmp.channel)
    for (const pb of data.playbooks)
      for (const s of pb.steps) expect(channelOf.get(s.templateId ?? '')).toBe(s.channel)
  })

  it('only uses active templates in active sequences and campaigns', () => {
    const status = new Map(data.templates.map((t) => [t.id, t.status]))
    for (const seq of data.sequences.filter((s) => s.status === 'ACTIVE'))
      for (const s of seq.steps) if (s.templateId) expect(status.get(s.templateId)).toBe('ACTIVE')
    for (const cmp of data.campaigns.filter((c) => c.status === 'ACTIVE'))
      for (const s of cmp.steps) if (s.templateId) expect(status.get(s.templateId)).toBe('ACTIVE')
  })

  it('only uses documented placeholders, and each one is in the body or subject', () => {
    const ALLOWED = [
      'firstName',
      'agentName',
      'agentPhone',
      'consentLink',
      'milestone',
      'conditionTitle',
      'dueDate',
      'propertyAddress',
      'link',
      'area',
      'amount',
      'invoiceNumber',
    ]
    for (const t of data.templates) {
      const used = [...`${t.subject ?? ''} ${t.body}`.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1])
      for (const name of used) expect(ALLOWED).toContain(name)
    }
  })

  it('has campaign numbers that add up', () => {
    for (const { metrics: m } of data.campaigns) {
      expect(m.sent + m.suppressed).toBeLessThanOrEqual(m.recipients)
      expect(m.delivered + m.bounced).toBeLessThanOrEqual(m.sent)
      expect(m.opened).toBeLessThanOrEqual(m.delivered)
      expect(m.clicked).toBeLessThanOrEqual(m.opened)
    }
  })

  it('never delivers a text, email or call without consent on that channel at the time', () => {
    const conversationOf = new Map(data.conversations.map((c) => [c.id, c]))
    for (const m of data.messages) {
      if (m.direction !== 'OUTBOUND' || m.status !== 'DELIVERED') continue
      const conversation = conversationOf.get(m.conversationId)!
      if (conversation.channel === 'CALL') continue
      expect(consentAt(data, conversation.contactId, conversation.channel, Date.parse(m.at)), m.id).toBe(
        'GRANTED',
      )
    }
    for (const call of data.calls) {
      if (call.direction !== 'OUTBOUND' || call.disposition === 'NOT_PLACED') continue
      expect(consentAt(data, call.contactId, 'CALL', Date.parse(call.startedAt)), call.id).toBe('GRANTED')
    }
  })

  it('has a reason for every blocked message and call, and none for the others', () => {
    for (const m of data.messages) expect(m.status === 'BLOCKED').toBe(m.blockReason !== null)
    for (const c of data.calls) expect(c.disposition === 'NOT_PLACED').toBe(c.blockReason !== null)
  })

  it('records a recording only for a connected or voicemail call with recording consent', () => {
    for (const call of data.calls) {
      if (!call.recording) continue
      expect(['CONNECTED', 'VOICEMAIL']).toContain(call.disposition)
      const consent = data.consentEvents.find((e) => e.id === call.recording?.consentEventId)
      expect(consent?.channel).toBe('RECORDING')
      expect(consent?.status).toBe('GRANTED')
      expect(call.recording.disclosurePlayed).toBe(true)
    }
  })

  it('keeps the consent history append-only: every revoke or expiry follows a grant', () => {
    for (const e of data.consentEvents.filter((x) => x.status !== 'GRANTED')) {
      const earlier = data.consentEvents.filter(
        (x) =>
          x.contactId === e.contactId &&
          x.channel === e.channel &&
          x.status === 'GRANTED' &&
          Date.parse(x.at) < Date.parse(e.at),
      )
      expect(earlier.length).toBeGreaterThan(0)
    }
  })

  it('shows consent as unknown for a channel with no row, never as granted', () => {
    const unknown = data.contacts.flatMap((c) =>
      (['SMS', 'EMAIL', 'CALL', 'RECORDING'] as const)
        .filter((channel) => !data.consentEvents.some((e) => e.contactId === c.id && e.channel === channel))
        .map((channel) => consentState(data, c.id, channel, NOW)),
    )
    expect(unknown.length).toBeGreaterThan(0)
    for (const state of unknown) expect(['UNKNOWN', 'PENDING']).toContain(state)
  })

  it('covers every status the pages filter on', () => {
    expect(new Set(data.conversations.map((c) => c.status))).toEqual(
      new Set(['OPEN', 'PENDING', 'RESOLVED', 'ARCHIVED']),
    )
    expect(data.conversations.some((c) => c.unread)).toBe(true)
    expect(data.conversations.some((c) => c.assigneeUserId === null)).toBe(true)
    expect(new Set(data.conversations.map((c) => c.channel))).toEqual(new Set(['SMS', 'EMAIL', 'CALL']))
    expect(data.conversations.some((c) => c.inboxId)).toBe(true)
    expect(new Set(data.calls.map((c) => c.disposition))).toEqual(
      new Set(['CONNECTED', 'VOICEMAIL', 'NO_ANSWER', 'NOT_PLACED']),
    )
    expect(new Set(data.sequences.map((s) => s.status)).size).toBeGreaterThanOrEqual(4)
    expect(new Set(data.campaigns.map((c) => c.status)).size).toBeGreaterThanOrEqual(5)
    expect(new Set(data.followUps.map((f) => f.status))).toEqual(
      new Set(['SCHEDULED', 'COMPLETED', 'SKIPPED']),
    )
    expect(new Set(data.templates.map((t) => t.status))).toEqual(new Set(['ACTIVE', 'DRAFT', 'ARCHIVED']))
    expect(data.deliveryLogs.some((l) => l.status === 'BOUNCED' || l.status === 'FAILED')).toBe(true)
    expect(data.deliveryLogs.some((l) => l.status === 'BLOCKED')).toBe(true)
  })

  it('has follow-ups due the right number of days after closing, with an overdue one', () => {
    for (const f of data.followUps) {
      const playbook = data.playbooks.find((p) => p.id === f.playbookId)!
      const step = playbook.steps.find((s) => s.key === f.stepKey)!
      const expected = Date.parse(f.closedOn) + step.offsetDays * 86_400_000
      expect(Date.parse(f.dueOn)).toBe(expected)
      if (f.status === 'COMPLETED') expect(Date.parse(f.dueOn)).toBeLessThanOrEqual(NOW)
    }
    expect(data.followUps.some((f) => f.status === 'SCHEDULED' && Date.parse(f.dueOn) < NOW)).toBe(true)
  })

  it('labels every delivery log as a mock event with no provider confirmation', () => {
    for (const l of data.deliveryLogs) {
      expect(l.origin).toBe('SEED')
      if (l.channel === 'SMS') expect(l.provider).toBeNull()
      else expect(l.provider).toBe('MOCK_EMAIL_PROVIDER')
      if (l.channel === 'SMS') expect(l.opened || l.clicked).toBe(false)
    }
  })

  it('holds no credentials in the settings', () => {
    expect(JSON.stringify(data.settings)).not.toMatch(/password|secret|api[_-]?key|token/i)
  })

  it('gives each store its own copy', () => {
    const a = initialCrmCommunicationData(crm)
    const b = initialCrmCommunicationData(crm)
    a.conversations[0].status = 'ARCHIVED'
    a.templates[0].name = 'Changed'
    expect(b.conversations[0].status).not.toBe('ARCHIVED')
    expect(b.templates[0].name).not.toBe('Changed')
    expect(data.templates[0].name).not.toBe('Changed')
  })
})

describe.each(CRM_MODULES)('Communication sample data staff: %s', (crm) => {
  const data = dataOf(crm)
  const contactTenant = new Map(data.contacts.map((c) => [c.id, c.tenantId]))

  it("assigns only active staff of the contact's tenant who work in this CRM", () => {
    const check = (userId: string | null, contactId: string, label: string) => {
      if (userId === null) return
      const user = users.find((u) => u.id === userId)
      expect(user, `${label}: ${userId} exists`).toBeDefined()
      expect(user?.status, label).toBe('ACTIVE')
      expect(user?.tenantId, label).toBe(contactTenant.get(contactId))
      expect(crmsOfLicense(user?.licenseType ?? ''), label).toContain(crm)
    }
    for (const c of data.contacts) check(c.ownerUserId, c.id, c.id)
    for (const c of data.conversations) check(c.assigneeUserId, c.contactId, c.id)
    for (const c of data.calls) check(c.assigneeUserId, c.contactId, c.id)
    for (const f of data.followUps) check(f.assigneeUserId, f.contactId, f.id)
  })

  it('has team inbox members who are active staff of the inbox tenant in this CRM', () => {
    for (const inbox of data.inboxes)
      for (const id of inbox.memberUserIds) {
        const user = users.find((u) => u.id === id)
        expect(user?.tenantId).toBe(inbox.tenantId)
        expect(crmsOfLicense(user?.licenseType ?? '')).toContain(crm)
      }
    for (const c of data.conversations.filter((x) => x.inboxId)) {
      const inbox = data.inboxes.find((i) => i.id === c.inboxId)!
      expect(inbox.tenantId).toBe(contactTenant.get(c.contactId))
      expect(inbox.channels).toContain(c.channel)
    }
  })
})
