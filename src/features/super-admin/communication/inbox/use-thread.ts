'use client'

import { useMemo, useState } from 'react'
import { notify } from '@/components/admin/notify'
import { UNASSIGNED, type ConversationRow } from '@/features/super-admin/communication/inbox/inbox-model'
import { renderTemplate, sampleValues } from '@/features/super-admin/communication/shared/placeholders'
import { useCommunicationScope } from '@/features/super-admin/communication/shared/scope'
import { assigneeOptions, staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import type { CrmModule } from '@/lib/crm-module'
import { BLOCK_REASON_LABEL } from '@/mocks/communication/block-reasons'
import { communicationNow } from '@/redux/communication/clock'
import {
  conversationAssigned,
  conversationReadChanged,
  conversationStatusChanged,
  noteAdded,
  replySent,
} from '@/redux/communication/communication-slice'
import { blockReasonFor } from '@/redux/communication/rules'

/**
 * Everything one open conversation needs, whatever it looks like: its messages, the reply being written, the internal
 * note, who it is assigned to and its status, with the actions that change them. Nothing is ever sent.
 */
export function useThread({
  crm,
  row,
  onBack,
}: {
  crm: CrmModule
  row: ConversationRow
  onBack: () => void
}) {
  const { data, dispatch, actingUserId, stamp } = useCommunication(crm)
  const { canWork, canManage } = useCommunicationScope()
  const { conversation, contact, messages } = row
  const email = conversation.channel === 'EMAIL'
  const voicemail = conversation.channel === 'CALL'
  const [draft, setDraft] = useState('')
  const [subject, setSubject] = useState(
    email && conversation.subject
      ? /^re:/i.test(conversation.subject)
        ? conversation.subject
        : `Re: ${conversation.subject}`
      : '',
  )
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const assignees = useMemo(() => assigneeOptions(data, crm, conversation), [data, crm, conversation])
  const inbox = data.inboxes.find((i) => i.id === conversation.inboxId)
  const templates = data.templates.filter((t) => t.status === 'ACTIVE' && t.channel === conversation.channel)
  const block = voicemail
    ? null
    : blockReasonFor(data, contact.id, conversation.channel as 'SMS' | 'EMAIL', communicationNow())
  const closed = conversation.status === 'RESOLVED' || conversation.status === 'ARCHIVED'

  const assign = (value: string) => {
    const next = value === UNASSIGNED ? null : value
    dispatch(
      conversationAssigned({
        crm,
        id: conversation.id,
        assigneeUserId: next,
        fromName: staffName(conversation.assigneeUserId),
        toName: staffName(next),
        ...stamp(),
      }),
    )
    notify.success('Assignment changed', `${contact.fullName} is now assigned to ${staffName(next)}.`)
  }
  const setStatus = (status: 'OPEN' | 'RESOLVED' | 'ARCHIVED') => {
    dispatch(conversationStatusChanged({ crm, id: conversation.id, status, ...stamp() }))
    notify.success(
      status === 'RESOLVED'
        ? 'Conversation resolved'
        : status === 'ARCHIVED'
          ? 'Conversation archived'
          : 'Conversation reopened',
      'Changed in this session only.',
    )
  }
  const insertTemplate = (id: string) => {
    const template = templates.find((t) => t.id === id)
    if (!template) return
    const values = sampleValues(contact, staffName(actingUserId))
    setDraft(renderTemplate(template.body, values))
    if (email && template.subject) setSubject(renderTemplate(template.subject, values))
    setError('')
  }
  const send = () => {
    if (!draft.trim()) {
      setError(email ? 'Write a message before sending.' : 'Write a text before sending.')
      return
    }
    if (email && !subject.trim()) {
      setError('Add a subject.')
      return
    }
    setError('')
    dispatch(
      replySent({
        crm,
        conversationId: conversation.id,
        body: draft,
        subject: email ? subject : null,
        ...stamp(),
      }),
    )
    if (block)
      notify.error('Blocked, not sent', `${BLOCK_REASON_LABEL[block]}. The attempt was recorded as blocked.`)
    else
      notify.success('Reply recorded (simulated)', 'Nothing was sent: no SMS or email provider is connected.')
    setDraft('')
  }
  const addNote = () => {
    if (!note.trim()) return
    dispatch(noteAdded({ crm, conversationId: conversation.id, body: note, ...stamp() }))
    notify.success('Note added', 'Only staff can see internal notes.')
    setNote('')
  }
  const markUnread = () => {
    dispatch(conversationReadChanged({ crm, id: conversation.id, unread: true }))
    onBack()
  }

  return {
    canWork,
    canManage,
    conversation,
    contact,
    messages,
    email,
    voicemail,
    draft,
    setDraft,
    subject,
    setSubject,
    error,
    setError,
    note,
    setNote,
    assignees,
    inbox,
    templates,
    block,
    closed,
    assign,
    setStatus,
    insertTemplate,
    send,
    addNote,
    markUnread,
  }
}
