import { describe, expect, it } from 'vitest'
import { ago } from '@/mocks/communication/build'
import type { Sequence, Template } from '@/mocks/communication/types'
import {
  activationProblem,
  callPlaced,
  campaignDuplicated,
  campaignStatusChanged,
  conversationAssigned,
  conversationStarToggled,
  conversationStarted,
  conversationStatusChanged,
  consentRecorded,
  consentRequestResolved,
  consentRequestSent,
  dncReleased,
  followUpChanged,
  makeInitialCommunicationState,
  nextConversationId,
  noteAdded,
  replySent,
  selectCommunication,
  sequenceDuplicated,
  sequenceSaved,
  sequenceStatusChanged,
  settingsSaved,
  suppressionRemoved,
  templateDeleted,
  templateDuplicated,
  templateSaved,
  templateStatusChanged,
  templateUsers,
  communicationReducer,
} from '@/redux/communication/communication-slice'
import { communicationNow, communicationNowIso } from '@/redux/communication/clock'
import { consentState } from '@/redux/communication/rules'

const stamp = { at: communicationNowIso(), byUserId: 'user_010' }
const start = () => ({ communication: makeInitialCommunicationState() })
type Root = ReturnType<typeof start>
const run = (root: Root, action: Parameters<typeof communicationReducer>[1]): Root => ({
  communication: communicationReducer(root.communication, action),
})
const mtg = (root: Root) => selectCommunication(root, 'mortgage')
const rlt = (root: Root) => selectCommunication(root, 'realtor')
const NOW = communicationNow

describe('communication slice: separation of the two CRMs', () => {
  it('keeps a separate set of data for each CRM, with different contacts', () => {
    const root = start()
    expect(mtg(root).contacts.length).toBeGreaterThan(0)
    expect(rlt(root).contacts.length).toBeGreaterThan(0)
    const mortgageIds = new Set(mtg(root).conversations.map((c) => c.id))
    for (const c of rlt(root).conversations) expect(mortgageIds.has(c.id)).toBe(false)
  })

  it('does nothing when an action names a record of the other CRM', () => {
    const root = start()
    const realtorConversation = rlt(root).conversations[0]
    const before = JSON.stringify(root.communication)
    let next = run(
      root,
      conversationStatusChanged({
        crm: 'mortgage',
        id: realtorConversation.id,
        status: 'ARCHIVED',
        ...stamp,
      }),
    )
    next = run(
      next,
      replySent({
        crm: 'mortgage',
        conversationId: realtorConversation.id,
        body: 'Hi',
        subject: null,
        ...stamp,
      }),
    )
    next = run(
      next,
      noteAdded({ crm: 'mortgage', conversationId: realtorConversation.id, body: 'x', ...stamp }),
    )
    next = run(
      next,
      conversationAssigned({
        crm: 'mortgage',
        id: realtorConversation.id,
        assigneeUserId: 'user_010',
        fromName: 'A',
        toName: 'B',
        ...stamp,
      }),
    )
    expect(JSON.stringify(next.communication)).toBe(before)
  })

  it('changes only the CRM that is named', () => {
    const root = start()
    const id = mtg(root).conversations[0].id
    const next = run(root, conversationStatusChanged({ crm: 'mortgage', id, status: 'RESOLVED', ...stamp }))
    expect(mtg(next).conversations.find((c) => c.id === id)?.status).toBe('RESOLVED')
    expect(rlt(next)).toEqual(rlt(root))
  })

  it('ignores a contact of the other CRM when starting a conversation or a call', () => {
    const root = start()
    const foreign = rlt(root).contacts[0].id
    let next = run(
      root,
      conversationStarted({
        crm: 'mortgage',
        id: nextConversationId('mortgage', 'SMS', mtg(root).conversations),
        contactId: foreign,
        channel: 'SMS',
        subject: null,
        body: 'Hello',
        assigneeUserId: 'user_010',
        ...stamp,
      }),
    )
    next = run(
      next,
      callPlaced({
        crm: 'mortgage',
        contactId: foreign,
        disposition: 'CONNECTED',
        durationSeconds: 30,
        summary: null,
        ...stamp,
      }),
    )
    expect(mtg(next).conversations).toHaveLength(mtg(root).conversations.length)
    expect(mtg(next).calls).toHaveLength(mtg(root).calls.length)
  })
})

describe('communication slice: conversations', () => {
  it('marks a conversation resolved, reopened and archived, and records each change on the timeline', () => {
    let root = start()
    const c = mtg(root).conversations.find((x) => x.status === 'OPEN')!
    const before = mtg(root).activity.length
    root = run(root, conversationStatusChanged({ crm: 'mortgage', id: c.id, status: 'RESOLVED', ...stamp }))
    root = run(root, conversationStatusChanged({ crm: 'mortgage', id: c.id, status: 'OPEN', ...stamp }))
    root = run(root, conversationStatusChanged({ crm: 'mortgage', id: c.id, status: 'ARCHIVED', ...stamp }))
    const texts = mtg(root)
      .activity.slice(before)
      .map((a) => a.text)
    expect(texts).toEqual(['Conversation resolved.', 'Conversation reopened.', 'Conversation archived.'])
    expect(mtg(root).conversations.find((x) => x.id === c.id)?.status).toBe('ARCHIVED')
  })

  it('does not record a change that changes nothing', () => {
    let root = start()
    const c = mtg(root).conversations.find((x) => x.status === 'OPEN')!
    const before = mtg(root).activity.length
    root = run(root, conversationStatusChanged({ crm: 'mortgage', id: c.id, status: 'OPEN', ...stamp }))
    expect(mtg(root).activity).toHaveLength(before)
  })

  it('assigns, reassigns and unassigns, describing each', () => {
    let root = start()
    const c = mtg(root).conversations.find((x) => x.assigneeUserId === null)!
    root = run(
      root,
      conversationAssigned({
        crm: 'mortgage',
        id: c.id,
        assigneeUserId: 'user_012',
        fromName: 'Unassigned',
        toName: 'Sofia Martinez',
        ...stamp,
      }),
    )
    root = run(
      root,
      conversationAssigned({
        crm: 'mortgage',
        id: c.id,
        assigneeUserId: 'user_013',
        fromName: 'Sofia Martinez',
        toName: 'Liam Okafor',
        ...stamp,
      }),
    )
    root = run(
      root,
      conversationAssigned({
        crm: 'mortgage',
        id: c.id,
        assigneeUserId: null,
        fromName: 'Liam Okafor',
        toName: 'Unassigned',
        ...stamp,
      }),
    )
    const texts = mtg(root)
      .activity.slice(-3)
      .map((a) => a.text)
    expect(texts).toEqual([
      'Assigned to Sofia Martinez.',
      'Reassigned from Sofia Martinez to Liam Okafor.',
      'Unassigned from Liam Okafor.',
    ])
  })

  it('adds an internal note, and ignores a blank one', () => {
    let root = start()
    const c = mtg(root).conversations[0]
    const notes = c.notes.length
    root = run(root, noteAdded({ crm: 'mortgage', conversationId: c.id, body: '   ', ...stamp }))
    root = run(
      root,
      noteAdded({ crm: 'mortgage', conversationId: c.id, body: ' Call back tomorrow ', ...stamp }),
    )
    const updated = mtg(root).conversations.find((x) => x.id === c.id)!
    expect(updated.notes).toHaveLength(notes + 1)
    expect(updated.notes.at(-1)?.body).toBe('Call back tomorrow')
  })
})

describe('communication slice: simulated sending checks consent first', () => {
  const smsFor = (root: Root, predicate: (id: string) => boolean) =>
    mtg(root).conversations.find((c) => c.channel === 'SMS' && predicate(c.contactId))!

  it('records a reply to a contact with SMS consent as sent (simulated), with a delivery log row', () => {
    let root = start()
    const c = smsFor(
      root,
      (id) =>
        consentState(mtg(root), id, 'SMS', NOW()) === 'GRANTED' &&
        !mtg(root).dncEntries.some((d) => d.contactId === id && d.status === 'ACTIVE'),
    )
    const messages = mtg(root).messages.length
    const logs = mtg(root).deliveryLogs.length
    root = run(
      root,
      replySent({
        crm: 'mortgage',
        conversationId: c.id,
        body: '  Thanks, see you Thursday.  ',
        subject: null,
        ...stamp,
      }),
    )
    const sent = mtg(root).messages.at(-1)!
    expect(mtg(root).messages).toHaveLength(messages + 1)
    expect(sent).toMatchObject({
      status: 'SENT',
      simulated: true,
      blockReason: null,
      body: 'Thanks, see you Thursday.',
    })
    const log = mtg(root).deliveryLogs.at(-1)!
    expect(mtg(root).deliveryLogs).toHaveLength(logs + 1)
    expect(log).toMatchObject({ origin: 'SIMULATED', status: 'SENT', messageId: sent.id })
    expect(mtg(root).conversations.find((x) => x.id === c.id)?.status).toBe('PENDING')
  })

  it('blocks a text to a contact who opted out, and keeps the conversation status', () => {
    let root = start()
    const c = smsFor(root, (id) => consentState(mtg(root), id, 'SMS', NOW()) === 'REVOKED')
    const status = c.status
    root = run(
      root,
      replySent({ crm: 'mortgage', conversationId: c.id, body: 'Quick question', subject: null, ...stamp }),
    )
    expect(mtg(root).messages.at(-1)).toMatchObject({ status: 'BLOCKED', blockReason: 'NO_VALID_CONSENT' })
    expect(mtg(root).deliveryLogs.at(-1)).toMatchObject({ status: 'BLOCKED', origin: 'SIMULATED' })
    expect(mtg(root).conversations.find((x) => x.id === c.id)?.status).toBe(status)
  })

  it('blocks a text when consent was never recorded, instead of assuming it', () => {
    let root = start()
    const contact = mtg(root).contacts.find(
      (x) =>
        consentState(mtg(root), x.id, 'SMS', NOW()) !== 'GRANTED' &&
        !mtg(root).dncEntries.some((d) => d.contactId === x.id && d.status === 'ACTIVE'),
    )!
    root = run(
      root,
      conversationStarted({
        crm: 'mortgage',
        id: nextConversationId('mortgage', 'SMS', mtg(root).conversations),
        contactId: contact.id,
        channel: 'SMS',
        subject: null,
        body: 'Hello there',
        assigneeUserId: 'user_012',
        ...stamp,
      }),
    )
    expect(mtg(root).messages.at(-1)).toMatchObject({ status: 'BLOCKED', blockReason: 'NO_VALID_CONSENT' })
  })

  it('does not treat consent for one channel as consent for another', () => {
    const root = start()
    const data = mtg(root)
    // Michael Turner: SMS only granted for text, a contact with email granted but SMS unknown exists.
    const emailOnly = data.contacts.find(
      (c) =>
        consentState(data, c.id, 'EMAIL', NOW()) === 'GRANTED' &&
        consentState(data, c.id, 'SMS', NOW()) !== 'GRANTED',
    )!
    expect(emailOnly).toBeDefined()
    const next = run(
      root,
      conversationStarted({
        crm: 'mortgage',
        id: nextConversationId('mortgage', 'SMS', mtg(root).conversations),
        contactId: emailOnly.id,
        channel: 'SMS',
        subject: null,
        body: 'Hi',
        assigneeUserId: 'user_012',
        ...stamp,
      }),
    )
    expect(mtg(next).messages.at(-1)?.status).toBe('BLOCKED')
    const email = run(
      root,
      conversationStarted({
        crm: 'mortgage',
        id: nextConversationId('mortgage', 'SMS', mtg(root).conversations),
        contactId: emailOnly.id,
        channel: 'EMAIL',
        subject: 'Hello',
        body: 'Hi',
        assigneeUserId: 'user_012',
        ...stamp,
      }),
    )
    expect(mtg(email).messages.at(-1)?.status).toBe('SENT')
  })

  it('blocks an email to a suppressed address, and a text to a number on a do-not-call list', () => {
    let root = start()
    const suppressed = mtg(root).suppressions.find((s) => s.status === 'ACTIVE')!
    root = run(
      root,
      conversationStarted({
        crm: 'mortgage',
        id: nextConversationId('mortgage', 'SMS', mtg(root).conversations),
        contactId: suppressed.contactId,
        channel: 'EMAIL',
        subject: 'Hi',
        body: 'Hello',
        assigneeUserId: 'user_012',
        ...stamp,
      }),
    )
    expect(mtg(root).messages.at(-1)).toMatchObject({ status: 'BLOCKED', blockReason: 'EMAIL_SUPPRESSED' })
    const dnc = mtg(root).dncEntries.find((d) => d.status === 'ACTIVE' && d.listType === 'INTERNAL')!
    root = run(
      root,
      conversationStarted({
        crm: 'mortgage',
        id: nextConversationId('mortgage', 'SMS', mtg(root).conversations),
        contactId: dnc.contactId,
        channel: 'SMS',
        subject: null,
        body: 'Hello',
        assigneeUserId: 'user_012',
        ...stamp,
      }),
    )
    expect(mtg(root).messages.at(-1)).toMatchObject({ status: 'BLOCKED', blockReason: 'INTERNAL_DNC' })
  })

  it('ignores an empty reply and cannot reply to a voicemail thread', () => {
    let root = start()
    const sms = mtg(root).conversations.find((c) => c.channel === 'SMS')!
    const voicemail = mtg(root).conversations.find((c) => c.channel === 'CALL')!
    const messages = mtg(root).messages.length
    root = run(
      root,
      replySent({ crm: 'mortgage', conversationId: sms.id, body: '   ', subject: null, ...stamp }),
    )
    root = run(
      root,
      replySent({ crm: 'mortgage', conversationId: voicemail.id, body: 'Hi', subject: null, ...stamp }),
    )
    expect(mtg(root).messages).toHaveLength(messages)
  })

  it('places a practice call only with call consent, and logs a stopped one as not placed', () => {
    let root = start()
    const ok = mtg(root).contacts.find(
      (c) =>
        consentState(mtg(root), c.id, 'CALL', NOW()) === 'GRANTED' &&
        !mtg(root).dncEntries.some((d) => d.contactId === c.id && d.status === 'ACTIVE'),
    )!
    const no = mtg(root).contacts.find((c) => consentState(mtg(root), c.id, 'CALL', NOW()) === 'UNKNOWN')!
    root = run(
      root,
      callPlaced({
        crm: 'mortgage',
        contactId: ok.id,
        disposition: 'CONNECTED',
        durationSeconds: 95.4,
        summary: 'Chatted',
        ...stamp,
      }),
    )
    expect(mtg(root).calls[0]).toMatchObject({
      disposition: 'CONNECTED',
      durationSeconds: 95,
      simulated: true,
      recording: null,
      blockReason: null,
    })
    root = run(
      root,
      callPlaced({
        crm: 'mortgage',
        contactId: no.id,
        disposition: 'CONNECTED',
        durationSeconds: 60,
        summary: null,
        ...stamp,
      }),
    )
    expect(mtg(root).calls[0]).toMatchObject({
      disposition: 'NOT_PLACED',
      durationSeconds: 0,
      blockReason: 'NO_VALID_CONSENT',
      simulated: true,
    })
  })
})

describe('communication slice: consent', () => {
  it('appends a row for a grant and a withdrawal and never edits the history', () => {
    let root = start()
    const contact = mtg(root).contacts.find(
      (c) =>
        consentState(mtg(root), c.id, 'SMS', NOW()) !== 'GRANTED' &&
        consentState(mtg(root), c.id, 'SMS', NOW()) !== 'REVOKED',
    )!
    const rows = mtg(root).consentEvents.length
    const original = JSON.stringify(mtg(root).consentEvents)
    root = run(
      root,
      consentRecorded({
        crm: 'mortgage',
        input: {
          contactId: contact.id,
          channel: 'SMS',
          status: 'GRANTED',
          source: 'ADMIN',
          note: 'Verbal consent noted on file',
          validUntil: null,
        },
        ...stamp,
      }),
    )
    expect(consentState(mtg(root), contact.id, 'SMS', NOW())).toBe('GRANTED')
    root = run(
      root,
      consentRecorded({
        crm: 'mortgage',
        input: {
          contactId: contact.id,
          channel: 'SMS',
          status: 'REVOKED',
          source: 'ADMIN',
          note: 'Asked us to stop',
          validUntil: null,
        },
        ...stamp,
      }),
    )
    expect(consentState(mtg(root), contact.id, 'SMS', NOW())).toBe('REVOKED')
    expect(mtg(root).consentEvents).toHaveLength(rows + 2)
    expect(JSON.stringify(mtg(root).consentEvents.slice(0, rows))).toBe(original)
  })

  it('records a consent without a note as nothing, and a contact of the other CRM as nothing', () => {
    const root = start()
    const contact = mtg(root).contacts[0]
    const foreign = rlt(root).contacts[0]
    const rows = mtg(root).consentEvents.length
    let next = run(
      root,
      consentRecorded({
        crm: 'mortgage',
        input: {
          contactId: contact.id,
          channel: 'SMS',
          status: 'GRANTED',
          source: 'ADMIN',
          note: '  ',
          validUntil: null,
        },
        ...stamp,
      }),
    )
    next = run(
      next,
      consentRecorded({
        crm: 'mortgage',
        input: {
          contactId: foreign.id,
          channel: 'SMS',
          status: 'GRANTED',
          source: 'ADMIN',
          note: 'x',
          validUntil: null,
        },
        ...stamp,
      }),
    )
    expect(mtg(next).consentEvents).toHaveLength(rows)
  })

  it('suppresses the email address when email consent is withdrawn, as the settings say', () => {
    let root = start()
    const contact = mtg(root).contacts.find(
      (c) =>
        consentState(mtg(root), c.id, 'EMAIL', NOW()) === 'GRANTED' &&
        !mtg(root).suppressions.some((s) => s.contactId === c.id),
    )!
    root = run(
      root,
      consentRecorded({
        crm: 'mortgage',
        input: {
          contactId: contact.id,
          channel: 'EMAIL',
          status: 'REVOKED',
          source: 'CONSENT_PAGE',
          note: 'Unsubscribed',
          validUntil: null,
        },
        ...stamp,
      }),
    )
    expect(
      mtg(root).suppressions.some(
        (s) => s.contactId === contact.id && s.status === 'ACTIVE' && s.reason === 'UNSUBSCRIBE',
      ),
    ).toBe(true)
  })

  it('shows a request as pending and turns it into grants when it is answered', () => {
    let root = start()
    const contact = mtg(root).contacts.find(
      (c) =>
        consentState(mtg(root), c.id, 'CALL', NOW()) === 'UNKNOWN' &&
        consentState(mtg(root), c.id, 'SMS', NOW()) === 'GRANTED',
    )
    expect(contact).toBeDefined()
    const expiresAt = new Date(communicationNow() + 7 * 86_400_000).toISOString()
    root = run(
      root,
      consentRequestSent({
        crm: 'mortgage',
        contactId: contact!.id,
        channels: ['CALL'],
        sentVia: 'EMAIL',
        expiresAt,
        ...stamp,
      }),
    )
    expect(consentState(mtg(root), contact!.id, 'CALL', NOW())).toBe('PENDING')
    expect(consentState(mtg(root), contact!.id, 'RECORDING', NOW())).toBe('UNKNOWN')
    const id = mtg(root).consentRequests[0].id
    root = run(
      root,
      consentRequestResolved({ crm: 'mortgage', id, outcome: 'COMPLETED', validUntil: expiresAt, ...stamp }),
    )
    expect(consentState(mtg(root), contact!.id, 'CALL', NOW())).toBe('GRANTED')
    expect(consentState(mtg(root), contact!.id, 'RECORDING', NOW())).toBe('UNKNOWN')
    expect(mtg(root).consentRequests[0].status).toBe('COMPLETED')
  })

  it('lets a request lapse without granting anything', () => {
    let root = start()
    const request = mtg(root).consentRequests.find((r) => r.status === 'SENT')!
    root = run(
      root,
      consentRequestResolved({
        crm: 'mortgage',
        id: request.id,
        outcome: 'EXPIRED',
        validUntil: stamp.at,
        ...stamp,
      }),
    )
    expect(mtg(root).consentRequests.find((r) => r.id === request.id)?.status).toBe('EXPIRED')
    expect(consentState(mtg(root), request.contactId, request.channelsRequested[0], NOW())).not.toBe(
      'GRANTED',
    )
  })

  it('releases an internal do-not-contact entry but not a federal one, and keeps a hard bounce suppressed', () => {
    let root = start()
    const internal = mtg(root).dncEntries.find((d) => d.listType === 'INTERNAL' && d.status === 'ACTIVE')!
    const federal = mtg(root).dncEntries.find((d) => d.listType === 'FEDERAL' && d.status === 'ACTIVE')!
    const bounce = mtg(root).suppressions.find((s) => s.reason === 'HARD_BOUNCE')!
    root = run(root, dncReleased({ crm: 'mortgage', id: internal.id, ...stamp }))
    root = run(root, dncReleased({ crm: 'mortgage', id: federal.id, ...stamp }))
    root = run(root, suppressionRemoved({ crm: 'mortgage', id: bounce.id, ...stamp }))
    expect(mtg(root).dncEntries.find((d) => d.id === internal.id)?.status).toBe('RELEASED')
    expect(mtg(root).dncEntries.find((d) => d.id === federal.id)?.status).toBe('ACTIVE')
    expect(mtg(root).suppressions.find((s) => s.id === bounce.id)?.status).toBe('ACTIVE')
  })
})

describe('communication slice: templates, sequences and campaigns', () => {
  const newTemplate = (over: Partial<Template> = {}): Template => ({
    id: 'mtg_tpl_new',
    crm: 'mortgage',
    channel: 'SMS',
    category: 'NURTURE',
    name: 'Brand new text',
    subject: null,
    body: 'Hi {{firstName}}',
    isSnippet: false,
    approvedForAiUse: false,
    status: 'DRAFT',
    updatedAt: stamp.at,
    updatedByUserId: 'user_010',
    ...over,
  })

  it('adds, edits and refuses a template whose name is taken on the same channel', () => {
    let root = start()
    const count = mtg(root).templates.length
    root = run(root, templateSaved({ crm: 'mortgage', template: newTemplate() }))
    root = run(
      root,
      templateSaved({ crm: 'mortgage', template: newTemplate({ body: 'Hi again {{firstName}}' }) }),
    )
    expect(mtg(root).templates).toHaveLength(count + 1)
    expect(mtg(root).templates.find((t) => t.id === 'mtg_tpl_new')?.body).toBe('Hi again {{firstName}}')
    const taken = mtg(root).templates[0]
    root = run(
      root,
      templateSaved({
        crm: 'mortgage',
        template: newTemplate({ id: 'mtg_tpl_dup', name: taken.name.toUpperCase(), channel: taken.channel }),
      }),
    )
    expect(mtg(root).templates).toHaveLength(count + 1)
  })

  it('refuses a template that names the other CRM', () => {
    const root = start()
    const next = run(root, templateSaved({ crm: 'mortgage', template: newTemplate({ crm: 'realtor' }) }))
    expect(mtg(next).templates).toHaveLength(mtg(root).templates.length)
  })

  it('duplicates a template as a draft with a free name, and again with a number', () => {
    let root = start()
    const source = mtg(root).templates.find((t) => t.status === 'ACTIVE')!
    root = run(root, templateDuplicated({ crm: 'mortgage', id: source.id, ...stamp }))
    root = run(root, templateDuplicated({ crm: 'mortgage', id: source.id, ...stamp }))
    const copies = mtg(root).templates.filter((t) => t.name.startsWith(`Copy of ${source.name}`))
    expect(copies.map((t) => t.name)).toEqual([`Copy of ${source.name}`, `Copy of ${source.name} (2)`])
    expect(copies.every((t) => t.status === 'DRAFT' && !t.approvedForAiUse)).toBe(true)
  })

  it('does not delete a template that a sequence, campaign or schedule uses', () => {
    let root = start()
    const used = mtg(root).sequences[0].steps.find((s) => s.templateId)!.templateId!
    expect(templateUsers(mtg(root), used).length).toBeGreaterThan(0)
    const count = mtg(root).templates.length
    root = run(root, templateDeleted({ crm: 'mortgage', id: used }))
    expect(mtg(root).templates).toHaveLength(count)
    const free = mtg(root).templates.find((t) => templateUsers(mtg(root), t.id).length === 0)!
    root = run(root, templateDeleted({ crm: 'mortgage', id: free.id }))
    expect(mtg(root).templates).toHaveLength(count - 1)
  })

  it('does not archive a template that an active sequence sends', () => {
    let root = start()
    const live = mtg(root)
      .sequences.find((s) => s.status === 'ACTIVE')!
      .steps.find((s) => s.templateId)!.templateId!
    root = run(root, templateStatusChanged({ crm: 'mortgage', id: live, status: 'ARCHIVED', ...stamp }))
    expect(mtg(root).templates.find((t) => t.id === live)?.status).toBe('ACTIVE')
  })

  it('activates, pauses and archives a sequence, but will not activate one with an inactive template', () => {
    let root = start()
    const draft = mtg(root).sequences.find((s) => s.status === 'DRAFT')!
    expect(activationProblem(mtg(root), draft.steps)).toMatch(/not active/)
    root = run(root, sequenceStatusChanged({ crm: 'mortgage', id: draft.id, status: 'ACTIVE', at: stamp.at }))
    expect(mtg(root).sequences.find((s) => s.id === draft.id)?.status).toBe('DRAFT')
    const paused = mtg(root).sequences.find((s) => s.status === 'PAUSED')!
    root = run(
      root,
      sequenceStatusChanged({ crm: 'mortgage', id: paused.id, status: 'ACTIVE', at: stamp.at }),
    )
    expect(mtg(root).sequences.find((s) => s.id === paused.id)?.status).toBe('ACTIVE')
    root = run(
      root,
      sequenceStatusChanged({ crm: 'mortgage', id: paused.id, status: 'ARCHIVED', at: stamp.at }),
    )
    expect(mtg(root).sequences.find((s) => s.id === paused.id)?.status).toBe('ARCHIVED')
  })

  it('refuses a sequence whose step uses a template of the other CRM', () => {
    const root = start()
    const sequence: Sequence = {
      ...structuredClone(mtg(root).sequences[0]),
      id: 'mtg_seq_new',
      name: 'Fresh sequence',
      status: 'DRAFT',
      steps: [
        {
          id: 'x',
          order: 1,
          channel: 'SMS',
          delayHours: 0,
          templateId: rlt(root).templates[0].id,
          createsTask: false,
        },
      ],
    }
    const next = run(root, sequenceSaved({ crm: 'mortgage', sequence }))
    expect(mtg(next).sequences.some((s) => s.id === 'mtg_seq_new')).toBe(false)
  })

  it('starts a campaign, which stamps its start date, and completes it with an end date', () => {
    let root = start()
    const scheduled = mtg(root).campaigns.find((c) => c.status === 'SCHEDULED')!
    root = run(
      root,
      campaignStatusChanged({ crm: 'mortgage', id: scheduled.id, status: 'ACTIVE', at: stamp.at }),
    )
    expect(mtg(root).campaigns.find((c) => c.id === scheduled.id)?.status).toBe('ACTIVE')
    root = run(
      root,
      campaignStatusChanged({ crm: 'mortgage', id: scheduled.id, status: 'COMPLETED', at: stamp.at }),
    )
    expect(mtg(root).campaigns.find((c) => c.id === scheduled.id)?.endAt).toBe(stamp.at)
  })
})

describe('communication slice: follow-ups and settings', () => {
  const scheduled = (root: Root) => mtg(root).followUps.find((f) => f.status === 'SCHEDULED')!

  it('completes, reopens and skips a follow-up, with history and a timeline entry each time', () => {
    let root = start()
    const f = scheduled(root)
    const activity = mtg(root).activity.length
    root = run(
      root,
      followUpChanged({
        crm: 'mortgage',
        id: f.id,
        change: { type: 'complete', note: 'Left a message' },
        ...stamp,
      }),
    )
    expect(mtg(root).followUps.find((x) => x.id === f.id)).toMatchObject({
      status: 'COMPLETED',
      note: 'Left a message',
    })
    root = run(root, followUpChanged({ crm: 'mortgage', id: f.id, change: { type: 'reopen' }, ...stamp }))
    root = run(
      root,
      followUpChanged({ crm: 'mortgage', id: f.id, change: { type: 'skip', reason: '  ' }, ...stamp }),
    )
    expect(mtg(root).followUps.find((x) => x.id === f.id)?.status).toBe('SCHEDULED')
    root = run(
      root,
      followUpChanged({
        crm: 'mortgage',
        id: f.id,
        change: { type: 'skip', reason: 'Borrower moved abroad' },
        ...stamp,
      }),
    )
    const done = mtg(root).followUps.find((x) => x.id === f.id)!
    expect(done.status).toBe('SKIPPED')
    expect(done.history.length).toBe(f.history.length + 3)
    expect(mtg(root).activity.length).toBe(activity + 3)
  })

  it('reschedules only a scheduled follow-up, to a valid date', () => {
    let root = start()
    const f = scheduled(root)
    root = run(
      root,
      followUpChanged({
        crm: 'mortgage',
        id: f.id,
        change: { type: 'reschedule', dueOn: 'tomorrow' },
        ...stamp,
      }),
    )
    expect(mtg(root).followUps.find((x) => x.id === f.id)?.dueOn).toBe(f.dueOn)
    root = run(
      root,
      followUpChanged({
        crm: 'mortgage',
        id: f.id,
        change: { type: 'reschedule', dueOn: '2027-01-15' },
        ...stamp,
      }),
    )
    expect(mtg(root).followUps.find((x) => x.id === f.id)?.dueOn).toBe('2027-01-15')
    const completed = mtg(root).followUps.find((x) => x.status === 'COMPLETED')!
    root = run(
      root,
      followUpChanged({
        crm: 'mortgage',
        id: completed.id,
        change: { type: 'reschedule', dueOn: '2027-02-01' },
        ...stamp,
      }),
    )
    expect(mtg(root).followUps.find((x) => x.id === completed.id)?.dueOn).toBe(completed.dueOn)
  })

  it('saves settings for the CRM it names, and refuses settings of the other CRM', () => {
    const root = start()
    const edited = { ...mtg(root).settings, senderName: 'Renamed sender' }
    let next = run(root, settingsSaved({ crm: 'mortgage', settings: edited }))
    expect(mtg(next).settings.senderName).toBe('Renamed sender')
    expect(rlt(next).settings.senderName).toBe(rlt(root).settings.senderName)
    next = run(next, settingsSaved({ crm: 'realtor', settings: { ...edited, crm: 'mortgage' } }))
    expect(rlt(next).settings.senderName).toBe(rlt(root).settings.senderName)
  })

  it('gives a new activity row an id no other row has', () => {
    let root = start()
    const c = mtg(root).conversations[0]
    for (let i = 0; i < 3; i += 1)
      root = run(root, noteAdded({ crm: 'mortgage', conversationId: c.id, body: `n${i}`, ...stamp }))
    const ids = mtg(root).activity.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ago(0)).toBeTruthy()
  })
})

describe('communication slice: duplicating', () => {
  it('copies a sequence as a draft with fresh step ids and no enrolments, leaving the original alone', () => {
    let root = start()
    const source = mtg(root).sequences[0]
    root = run(root, sequenceDuplicated({ crm: 'mortgage', id: source.id, ...stamp }))
    const copy = mtg(root).sequences.at(-1)!
    expect(copy).toMatchObject({
      name: `Copy of ${source.name}`,
      status: 'DRAFT',
      enrollments: { active: 0, completed: 0, exited: 0 },
    })
    expect(copy.steps).toHaveLength(source.steps.length)
    expect(copy.steps.every((s) => s.id.startsWith(copy.id))).toBe(true)
    expect(mtg(root).sequences[0]).toEqual(source)
  })

  it('copies a campaign as a draft with no dates and no results', () => {
    let root = start()
    const source = mtg(root).campaigns.find((c) => c.status === 'ACTIVE')!
    root = run(root, campaignDuplicated({ crm: 'mortgage', id: source.id, ...stamp }))
    const copy = mtg(root).campaigns.at(-1)!
    expect(copy).toMatchObject({ status: 'DRAFT', startAt: null, endAt: null })
    expect(copy.metrics).toMatchObject({ sent: 0, opened: 0, recipients: source.audienceSize })
  })
})

describe('communication slice: starring a conversation', () => {
  it('stars a conversation, takes the star off, and leaves the other conversations alone', () => {
    const root = start()
    const [first, second] = mtg(root).conversations
    expect(first.starred).toBeUndefined()
    const starred = run(root, conversationStarToggled({ crm: 'mortgage', id: first.id }))
    expect(mtg(starred).conversations.find((c) => c.id === first.id)?.starred).toBe(true)
    expect(mtg(starred).conversations.find((c) => c.id === second.id)?.starred).toBeUndefined()
    const off = run(starred, conversationStarToggled({ crm: 'mortgage', id: first.id }))
    expect(mtg(off).conversations.find((c) => c.id === first.id)?.starred).toBe(false)
  })

  it('does nothing for a conversation of the other CRM or one that does not exist', () => {
    const root = start()
    const realtorId = rlt(root).conversations[0].id
    const before = JSON.stringify(root.communication)
    expect(
      JSON.stringify(run(root, conversationStarToggled({ crm: 'mortgage', id: realtorId })).communication),
    ).toBe(before)
    expect(
      JSON.stringify(run(root, conversationStarToggled({ crm: 'mortgage', id: 'nope' })).communication),
    ).toBe(before)
  })
})
