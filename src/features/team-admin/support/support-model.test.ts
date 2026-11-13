import { describe, expect, it } from 'vitest'
import {
  addAttachments,
  averageFirstResponse,
  durationText,
  firstResponseMinutes,
  formErrors,
  formatSize,
  handlerLabel,
  isClosedStatus,
  minutesText,
  replySchema,
  slaState,
  snippet,
  threadsOf,
  ticketSchema,
  toAttachment,
  visibleMessages,
} from '@/features/team-admin/support/support-model'
import {
  makeInitialSupportState,
  type MessageRecord,
  type TicketRecord,
} from '@/redux/team-admin/support-slice'

const H = 3_600_000
const T0 = Date.parse('2026-10-20T12:00:00Z')
const ticket = (over: Partial<TicketRecord> = {}): TicketRecord => ({
  id: 't',
  subject: 's',
  tenantId: 'tenant_001',
  resellerId: null,
  openedByUserId: 'u',
  assignedToUserId: null,
  category: 'BUG',
  priority: 'NORMAL',
  status: 'OPEN',
  escalationLevel: 'PLATFORM',
  openedAt: '2026-10-20T12:00:00Z',
  firstResponseAt: null,
  resolvedAt: null,
  slaDueAt: '2026-10-21T12:00:00Z',
  lastActivityAt: '2026-10-20T12:00:00Z',
  ...over,
})
const message = (over: Partial<MessageRecord> = {}): MessageRecord => ({
  id: 'm1',
  ticketId: 't',
  tenantId: 'tenant_001',
  authorUserId: 'u',
  body: 'hello',
  isInternal: false,
  createdAt: '2026-10-20T12:00:00Z',
  attachments: [],
  customerRead: true,
  ...over,
})

describe('durationText', () => {
  it('uses the biggest unit that fits', () => {
    expect(durationText(0)).toBe('0 min')
    expect(durationText(45 * 60_000)).toBe('45 min')
    expect(durationText(59.6 * 60_000)).toBe('1 h')
    expect(durationText(6 * H)).toBe('6 h')
    expect(durationText(47 * H)).toBe('47 h')
    expect(durationText(72 * H)).toBe('3 days')
    expect(durationText(-5 * H)).toBe('0 min')
  })
})

describe('slaState', () => {
  it('is on track well before the due time and due soon in the last quarter of the window', () => {
    expect(slaState(ticket(), T0 + 2 * H)).toMatchObject({
      kind: 'ON_TRACK',
      text: 'Due in 22 h',
      tone: 'success',
    })
    expect(slaState(ticket(), T0 + 20 * H)).toMatchObject({
      kind: 'DUE_SOON',
      text: 'Due in 4 h',
      tone: 'warning',
    })
  })
  it('is due soon in the last two hours even of a short window', () => {
    const t = ticket({ slaDueAt: '2026-10-20T16:00:00Z' })
    expect(slaState(t, T0 + 2.5 * H).kind).toBe('DUE_SOON')
    expect(slaState(t, T0).kind).toBe('ON_TRACK')
  })
  it('is overdue after the due time, and says by how much', () => {
    expect(slaState(ticket(), T0 + 24 * H + 1)).toMatchObject({ kind: 'OVERDUE', tone: 'danger' })
    expect(slaState(ticket(), T0 + 27 * H).text).toBe('Overdue by 3 h')
    expect(slaState(ticket(), T0 + 24 * H).kind).toBe('DUE_SOON')
  })
  it('says a finished ticket met its time when it was resolved by the due time, and how late when it was not', () => {
    expect(
      slaState(ticket({ status: 'RESOLVED', resolvedAt: '2026-10-21T11:59:00Z' }), T0 + 99 * H),
    ).toMatchObject({ kind: 'MET', tone: 'success' })
    expect(slaState(ticket({ status: 'CLOSED', resolvedAt: '2026-10-21T12:00:00Z' }), T0 + 99 * H).kind).toBe(
      'MET',
    )
    expect(
      slaState(ticket({ status: 'RESOLVED', resolvedAt: '2026-10-21T15:00:00Z' }), T0 + 99 * H),
    ).toMatchObject({ kind: 'MISSED', text: 'Resolved 3 h late' })
    expect(slaState(ticket({ status: 'CLOSED', resolvedAt: null }), T0 + 99 * H).kind).toBe('MET')
  })
})

describe('first answer', () => {
  it('counts minutes from opening to the first answer', () => {
    expect(
      firstResponseMinutes({ openedAt: '2026-10-14T14:30:00Z', firstResponseAt: '2026-10-14T14:55:00Z' }),
    ).toBe(25)
    expect(firstResponseMinutes({ openedAt: '2026-10-14T14:30:00Z', firstResponseAt: null })).toBeNull()
    expect(
      firstResponseMinutes({ openedAt: '2026-10-14T14:30:00Z', firstResponseAt: '2026-10-14T14:00:00Z' }),
    ).toBe(0)
  })
  it('averages the tickets that have an answer', () => {
    expect(
      averageFirstResponse([
        { openedAt: '2026-10-14T14:00:00Z', firstResponseAt: '2026-10-14T14:20:00Z' },
        { openedAt: '2026-10-14T14:00:00Z', firstResponseAt: '2026-10-14T15:00:00Z' },
        { openedAt: '2026-10-14T14:00:00Z', firstResponseAt: null },
      ]),
    ).toBe(40)
    expect(averageFirstResponse([])).toBeNull()
    expect(minutesText(null)).toBe('None yet')
    expect(minutesText(90)).toBe('2 h')
  })
})

describe('words', () => {
  it('says who is handling a ticket', () => {
    expect(handlerLabel('PLATFORM', null)).toBe('Platform support')
    expect(handlerLabel('RESELLER', 'Summit Group')).toBe('Summit Group')
    expect(handlerLabel('RESELLER', null)).toBe('Your partner')
    expect(handlerLabel('TENANT', null)).toBe('Your organization')
  })
  it('knows which statuses are finished', () => {
    expect(isClosedStatus('RESOLVED')).toBe(true)
    expect(isClosedStatus('CLOSED')).toBe(true)
    for (const s of ['OPEN', 'IN_PROGRESS', 'WAITING_ON_CUSTOMER', 'ESCALATED'])
      expect(isClosedStatus(s)).toBe(false)
  })
  it('writes a file size', () => {
    expect(formatSize(184)).toBe('184 KB')
    expect(formatSize(0.2)).toBe('1 KB')
    expect(formatSize(2310)).toBe('2.3 MB')
    expect(formatSize(1024)).toBe('1 MB')
  })
  it('cuts a message to a line', () => {
    expect(snippet('  a   b\nc ')).toBe('a b c')
    expect(snippet('x'.repeat(100), 10)).toBe(`${'x'.repeat(9)}…`)
    expect(snippet('short', 10)).toBe('short')
  })
})

describe('messages and threads', () => {
  it('leaves out a note for support only and orders the rest oldest first', () => {
    const list = [
      message({ id: 'b', createdAt: '2026-10-20T13:00:00Z' }),
      message({ id: 'a', createdAt: '2026-10-20T12:00:00Z' }),
      message({ id: 'n', isInternal: true, createdAt: '2026-10-20T12:30:00Z' }),
      message({ id: 'x', ticketId: 'other' }),
    ]
    expect(visibleMessages(list, 't').map((m) => m.id)).toEqual(['a', 'b'])
  })
  it('makes a thread for each ticket, the newest activity first, counting what is unread', () => {
    const tickets = [
      ticket({ id: 'old', lastActivityAt: '2026-10-19T00:00:00Z' }),
      ticket({ id: 'new', lastActivityAt: '2026-10-20T00:00:00Z' }),
    ]
    const messages = [
      message({ id: '1', ticketId: 'old' }),
      message({ id: '2', ticketId: 'new', customerRead: false }),
      message({ id: '3', ticketId: 'new', customerRead: false, createdAt: '2026-10-20T13:00:00Z' }),
      message({ id: '4', ticketId: 'new', customerRead: false, isInternal: true }),
    ]
    const threads = threadsOf(tickets, messages)
    expect(threads.map((t) => t.ticket.id)).toEqual(['new', 'old'])
    expect(threads[0]).toMatchObject({ unread: 2, last: { id: '3' } })
    expect(threads[1]).toMatchObject({ unread: 0 })
    expect(threadsOf([ticket({ id: 'empty' })], [])[0]).toMatchObject({
      last: undefined,
      unread: 0,
      messages: [],
    })
  })
  it('never shows an organization a note for support in the sample data', () => {
    const state = makeInitialSupportState()
    const notes = state.messages.filter((m) => m.isInternal)
    expect(notes.length).toBeGreaterThan(0)
    for (const n of notes) {
      expect(visibleMessages(state.messages, n.ticketId).some((m) => m.id === n.id)).toBe(false)
    }
  })
})

describe('forms', () => {
  const good = {
    subject: 'Pipeline page is slow',
    category: 'BUG',
    priority: 'NORMAL',
    body: 'It takes ten seconds to load.',
  }
  it('accepts a good ticket', () => {
    expect(formErrors(ticketSchema, good)).toEqual({})
  })
  it('asks for a subject, what it is about, how urgent and what happened', () => {
    const e = formErrors(ticketSchema, { subject: '', category: '', priority: '', body: '' })
    expect(Object.keys(e).sort()).toEqual(['body', 'category', 'priority', 'subject'])
    expect(formErrors(ticketSchema, { ...good, subject: 'Hi' }).subject).toMatch(/at least 5/)
    expect(formErrors(ticketSchema, { ...good, subject: 'x'.repeat(121) }).subject).toMatch(/120/)
    expect(formErrors(ticketSchema, { ...good, body: 'short' }).body).toMatch(/at least 10/)
    expect(formErrors(ticketSchema, { ...good, body: 'x'.repeat(2001) }).body).toMatch(/2000/)
    expect(formErrors(ticketSchema, { ...good, subject: '     ' }).subject).toBeDefined()
  })
  it('asks for a message to reply', () => {
    expect(formErrors(replySchema, { body: '  ' }).body).toBe('Write a message.')
    expect(formErrors(replySchema, { body: 'ok' })).toEqual({})
  })
})

describe('attachments', () => {
  it('keeps a file’s name and its size in kilobytes, at least one', () => {
    expect(toAttachment({ name: 'a.png', size: 184_320 })).toEqual({ name: 'a.png', sizeKb: 180 })
    expect(toAttachment({ name: 'tiny.txt', size: 10 })).toEqual({ name: 'tiny.txt', sizeKb: 1 })
  })
  it('adds files, once each, and says what was refused', () => {
    const a = { name: 'a.png', sizeKb: 10 }
    const b = { name: 'b.png', sizeKb: 20 }
    expect(addAttachments([a], [a, b])).toEqual({ list: [a, b], refused: [] })
    const big = { name: 'big.mov', sizeKb: 25 * 1024 + 1 }
    expect(addAttachments([], [big]).refused).toEqual(['big.mov is bigger than 25 MB.'])
    const many = addAttachments(
      [a, b],
      [
        { name: 'c', sizeKb: 1 },
        { name: 'd', sizeKb: 1 },
        { name: 'e', sizeKb: 1 },
      ],
    )
    expect(many.list).toHaveLength(3)
    expect(many.refused).toEqual(['Only 3 files can be attached.'])
  })
})
