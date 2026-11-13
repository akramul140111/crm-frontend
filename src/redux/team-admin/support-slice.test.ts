import { describe, expect, it } from 'vitest'
import {
  MAX_ATTACHMENT_KB,
  SLA_HOURS,
  attachmentProblem,
  makeInitialSupportState,
  messageSent,
  nextTicketId,
  supportReducer,
  threadRead,
  ticketOpened,
  type SupportState,
} from '@/redux/team-admin/support-slice'

const AT = '2026-10-20T16:00:00Z'
const fresh = makeInitialSupportState()
const open = (state: SupportState, over: Partial<Parameters<typeof ticketOpened>[0]> = {}) =>
  supportReducer(
    state,
    ticketOpened({
      tenantId: 'tenant_001',
      resellerId: null,
      byUserId: 'user_010',
      at: AT,
      subject: 'The pipeline page is slow',
      category: 'BUG',
      priority: 'NORMAL',
      body: 'It takes ten seconds to load the Purchase pipeline.',
      attachments: [],
      ...over,
    }),
  )
const reply = (
  state: SupportState,
  ticketId: string,
  over: Partial<Parameters<typeof messageSent>[0]> = {},
) =>
  supportReducer(
    state,
    messageSent({
      ticketId,
      tenantId: 'tenant_001',
      byUserId: 'user_010',
      at: AT,
      body: 'Thank you',
      attachments: [],
      ...over,
    }),
  )
const ticket = (state: SupportState, id: string) => state.tickets.find((t) => t.id === id)!

describe('the sample', () => {
  it('starts with the tickets and messages of every organization, as the platform has them', () => {
    expect(fresh.tickets).toHaveLength(14)
    expect(fresh.messages).toHaveLength(30)
    expect(ticket(fresh, 'support_ticket_010')).toMatchObject({
      tenantId: 'tenant_001',
      status: 'OPEN',
      priority: 'HIGH',
    })
  })
  it('keeps the last time something happened on each ticket', () => {
    expect(ticket(fresh, 'support_ticket_001').lastActivityAt).toBe('2026-10-15T16:30:00Z')
    expect(ticket(fresh, 'support_ticket_010').lastActivityAt).toBe('2026-10-18T09:30:00Z')
  })
  it('marks what support wrote last on an open ticket as unread, and nothing else', () => {
    const unread = fresh.messages.filter((m) => !m.customerRead).map((m) => m.ticketId)
    expect(unread).toContain('support_ticket_002')
    expect(unread).toContain('support_ticket_006')
    expect(unread).toContain('support_ticket_011')
    // a resolved ticket, a note for support only, and the customer's own message are never unread
    expect(unread).not.toContain('support_ticket_001')
    expect(unread).not.toContain('support_ticket_013')
    expect(fresh.messages.filter((m) => m.isInternal).every((m) => m.customerRead)).toBe(true)
    expect(fresh.messages.find((m) => m.id === 'ticket_message_ext_10a')!.customerRead).toBe(true)
  })
})

describe('attachmentProblem', () => {
  it('accepts up to three files of up to 25 MB', () => {
    expect(attachmentProblem([])).toBeNull()
    expect(attachmentProblem([{ name: 'a.png', sizeKb: MAX_ATTACHMENT_KB }])).toBeNull()
    expect(attachmentProblem(Array.from({ length: 3 }, (_, i) => ({ name: `f${i}`, sizeKb: 1 })))).toBeNull()
  })
  it('refuses a fourth file, a file over 25 MB, an empty file and a nameless one', () => {
    expect(attachmentProblem(Array.from({ length: 4 }, (_, i) => ({ name: `f${i}`, sizeKb: 1 })))).toMatch(
      /up to 3/,
    )
    expect(attachmentProblem([{ name: 'big.mov', sizeKb: MAX_ATTACHMENT_KB + 1 }])).toMatch(/25 MB/)
    expect(attachmentProblem([{ name: 'e.txt', sizeKb: 0 }])).toMatch(/empty/)
    expect(attachmentProblem([{ name: ' ', sizeKb: 1 }])).toMatch(/name/)
    expect(attachmentProblem([{ name: 'x'.repeat(121), sizeKb: 1 }])).toMatch(/name/)
  })
})

describe('ticketOpened', () => {
  it('opens a ticket with the next id, no one assigned, and the time the priority allows', () => {
    const next = open(fresh)
    const made = next.tickets.at(-1)!
    expect(made).toMatchObject({
      id: 'support_ticket_015',
      tenantId: 'tenant_001',
      openedByUserId: 'user_010',
      assignedToUserId: null,
      status: 'OPEN',
      firstResponseAt: null,
      resolvedAt: null,
      escalationLevel: 'PLATFORM',
      slaDueAt: '2026-10-21T16:00:00.000Z',
    })
    expect(nextTicketId(fresh.tickets)).toBe('support_ticket_015')
    expect(next.messages.at(-1)).toMatchObject({
      ticketId: 'support_ticket_015',
      authorUserId: 'user_010',
      customerRead: true,
      isInternal: false,
    })
  })
  it('gives each priority its time to answer', () => {
    for (const [p, hours] of Object.entries(SLA_HOURS)) {
      const made = open(fresh, {
        priority: p as keyof typeof SLA_HOURS,
        subject: `Subject for ${p}`,
      }).tickets.at(-1)!
      expect(Date.parse(made.slaDueAt) - Date.parse(made.openedAt)).toBe(hours * 3_600_000)
    }
    expect(SLA_HOURS).toEqual({ URGENT: 4, HIGH: 8, NORMAL: 24, LOW: 72 })
  })
  it('sends a partner’s account to the partner first', () => {
    const made = open(fresh, {
      tenantId: 'tenant_004',
      resellerId: 'reseller_001',
      byUserId: 'user_040',
    }).tickets.at(-1)!
    expect(made).toMatchObject({ escalationLevel: 'RESELLER', resellerId: 'reseller_001' })
  })
  it('trims the subject, the text and the file names', () => {
    const made = open(fresh, {
      subject: '  Slow pipeline page  ',
      body: '  Ten seconds to load, every time.  ',
      attachments: [{ name: ' a.png ', sizeKb: 3 }],
    })
    expect(made.tickets.at(-1)!.subject).toBe('Slow pipeline page')
    expect(made.messages.at(-1)).toMatchObject({
      body: 'Ten seconds to load, every time.',
      attachments: [{ name: 'a.png', sizeKb: 3 }],
    })
  })
  it('refuses a ticket that is not valid, and changes nothing', () => {
    for (const bad of [
      { subject: 'Hi' },
      { subject: 'x'.repeat(121) },
      { body: 'short' },
      { body: 'x'.repeat(2001) },
      { category: 'NOPE' as never },
      { priority: 'NOW' as never },
      { attachments: Array.from({ length: 4 }, (_, i) => ({ name: `f${i}`, sizeKb: 1 })) },
    ]) {
      expect(open(fresh, bad)).toBe(fresh)
    }
  })
  it('does not open the same question twice while the first is open, but may once it is finished', () => {
    const once = open(fresh, { subject: 'Facebook Ads connection shows an expired token' })
    expect(once).toBe(fresh)
    const resolved = open(fresh, { subject: 'Checklist items not syncing after document upload' })
    expect(resolved.tickets).toHaveLength(fresh.tickets.length + 1)
    const twice = open(open(fresh), {})
    expect(twice.tickets).toHaveLength(fresh.tickets.length + 1)
  })
  it('allows the same subject in another organization', () => {
    const a = open(fresh)
    expect(open(a, { tenantId: 'tenant_002', byUserId: 'user_020' }).tickets).toHaveLength(
      a.tickets.length + 1,
    )
  })
})

describe('messageSent', () => {
  it('adds a reply and marks everything on the ticket as read', () => {
    const next = reply(fresh, 'support_ticket_010')
    expect(next.messages.at(-1)).toMatchObject({
      ticketId: 'support_ticket_010',
      body: 'Thank you',
      authorUserId: 'user_010',
      isInternal: false,
    })
    expect(ticket(next, 'support_ticket_010').lastActivityAt).toBe(AT)
    expect(ticket(next, 'support_ticket_010').status).toBe('OPEN')
  })
  it('puts a ticket that waited on the customer back to work, with its owner when it has one', () => {
    const waiting = reply(fresh, 'support_ticket_011', { tenantId: 'tenant_005', byUserId: 'user_050' })
    expect(ticket(waiting, 'support_ticket_011').status).toBe('IN_PROGRESS')
    const noOwner = supportReducer(
      {
        ...fresh,
        tickets: fresh.tickets.map((t) =>
          t.id === 'support_ticket_011' ? { ...t, assignedToUserId: null } : t,
        ),
      },
      messageSent({
        ticketId: 'support_ticket_011',
        tenantId: 'tenant_005',
        byUserId: 'user_050',
        at: AT,
        body: 'Here it is',
        attachments: [],
      }),
    )
    expect(ticket(noOwner, 'support_ticket_011').status).toBe('OPEN')
  })
  it('reopens a resolved ticket', () => {
    const next = reply(fresh, 'support_ticket_001')
    expect(ticket(next, 'support_ticket_001')).toMatchObject({ status: 'IN_PROGRESS', resolvedAt: null })
  })
  it('takes no reply on a closed ticket', () => {
    expect(reply(fresh, 'support_ticket_005', { tenantId: 'tenant_006' })).toBe(fresh)
  })
  it('does not change the status of a ticket that is being worked or escalated', () => {
    expect(
      ticket(reply(fresh, 'support_ticket_002', { tenantId: 'tenant_004' }), 'support_ticket_002').status,
    ).toBe('IN_PROGRESS')
    expect(
      ticket(reply(fresh, 'support_ticket_013', { tenantId: 'tenant_004' }), 'support_ticket_013').status,
    ).toBe('ESCALATED')
  })
  it('refuses an empty or too long message and bad files', () => {
    for (const bad of [
      { body: '' },
      { body: '   ' },
      { body: 'x'.repeat(2001) },
      { attachments: [{ name: 'big', sizeKb: MAX_ATTACHMENT_KB + 1 }] },
    ]) {
      expect(reply(fresh, 'support_ticket_010', bad)).toBe(fresh)
    }
  })
  it('does not write on a ticket of another organization or one that does not exist', () => {
    expect(reply(fresh, 'support_ticket_003')).toBe(fresh)
    expect(reply(fresh, 'support_ticket_999')).toBe(fresh)
  })
  it('numbers the messages one after the other', () => {
    const next = reply(reply(fresh, 'support_ticket_010'), 'support_ticket_010')
    const ids = next.messages.slice(-2).map((m) => m.id)
    expect(ids).toEqual(['ticket_message_021', 'ticket_message_022'])
  })
})

describe('threadRead', () => {
  it('marks what support wrote on a ticket as read, for that organization only', () => {
    const next = supportReducer(fresh, threadRead({ ticketId: 'support_ticket_002', tenantId: 'tenant_004' }))
    expect(
      next.messages.filter((m) => m.ticketId === 'support_ticket_002').every((m) => m.customerRead),
    ).toBe(true)
    expect(
      supportReducer(fresh, threadRead({ ticketId: 'support_ticket_002', tenantId: 'tenant_001' })),
    ).toBe(fresh)
  })
  it('does nothing when everything is read already', () => {
    expect(
      supportReducer(fresh, threadRead({ ticketId: 'support_ticket_001', tenantId: 'tenant_001' })),
    ).toBe(fresh)
  })
})
