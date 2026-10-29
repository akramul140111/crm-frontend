'use client'

import {
  ArchiveIcon,
  ArrowLeftIcon,
  CheckCircle2Icon,
  MailOpenIcon,
  RotateCcwIcon,
  SendIcon,
  UserRoundIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { UNASSIGNED, type ConversationRow } from '@/features/super-admin/communication/inbox/inbox-model'
import { renderTemplate, sampleValues } from '@/features/super-admin/communication/shared/placeholders'
import { formatDateTime } from '@/features/super-admin/communication/shared/format'
import { ChannelBadge, ConversationStatusBadge } from '@/features/super-admin/communication/shared/labels'
import { assigneeOptions, staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import type { CrmModule } from '@/lib/crm-module'
import { BLOCK_REASON_LABEL } from '@/mocks/communication/block-reasons'
import type { Message } from '@/mocks/communication/types'
import { communicationNow } from '@/redux/communication/clock'
import {
  conversationAssigned,
  conversationReadChanged,
  conversationStatusChanged,
  noteAdded,
  replySent,
} from '@/redux/communication/communication-slice'
import { blockReasonFor } from '@/redux/communication/rules'
import { cn } from '@/lib/utils'

function MessageBubble({ message, email }: { message: Message; email: boolean }) {
  const inbound = message.direction === 'INBOUND'
  const blocked = message.status === 'BLOCKED'
  const failed = message.status === 'FAILED' || message.status === 'BOUNCED'
  return (
    <li
      className={cn('flex flex-col gap-1', inbound ? 'items-start' : 'items-end')}
      data-direction={message.direction}
    >
      <div
        className={cn(
          'max-w-[85%] rounded-xl px-3 py-2 text-sm break-words whitespace-pre-wrap',
          inbound ? 'bg-muted text-foreground' : 'bg-primary text-primary-foreground',
          (blocked || failed) && 'border-destructive text-foreground border border-dashed bg-transparent',
        )}
      >
        {email && message.subject && <p className="mb-1 font-medium">{message.subject}</p>}
        {message.body}
      </div>
      <p className="text-muted-foreground flex flex-wrap gap-x-2 text-xs">
        <span>{inbound ? 'Received' : staffName(message.authorUserId)}</span>
        <span>{formatDateTime(message.at)}</span>
        {message.simulated && !blocked && <span>Simulated, not sent</span>}
        {!message.simulated && !inbound && message.status === 'DELIVERED' && (
          <span>Delivered (mock event)</span>
        )}
        {failed && (
          <span className="text-destructive">{message.status === 'BOUNCED' ? 'Bounced' : 'Failed'}</span>
        )}
      </p>
      {blocked && message.blockReason && (
        <p className="text-destructive text-xs">Blocked: {BLOCK_REASON_LABEL[message.blockReason]}</p>
      )}
    </li>
  )
}

/** One conversation: its messages, internal notes, assignment, status and a reply box. Nothing is ever sent. */
export function ThreadPanel({
  crm,
  row,
  onBack,
  onOpenContact,
}: {
  crm: CrmModule
  row: ConversationRow
  onBack: () => void
  onOpenContact: () => void
}) {
  const { data, dispatch, actingUserId, stamp } = useCommunication(crm)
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

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-slot="thread-panel">
      <div className="flex flex-col gap-3 border-b p-4">
        <div className="flex items-start gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            className="lg:hidden"
            onClick={onBack}
            aria-label="Back to the list"
          >
            <ArrowLeftIcon aria-hidden />
          </Button>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="truncate text-lg">{contact.fullName}</h2>
            <p className="text-muted-foreground truncate text-sm">
              {email ? (conversation.subject ?? 'No subject') : contact.phone}
              {contact.record ? ` · ${contact.record.label}` : ''}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <ChannelBadge channel={conversation.channel} />
              <ConversationStatusBadge status={conversation.status} />
              {inbox && <span className="text-muted-foreground text-xs">{inbox.name}</span>}
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={onOpenContact}>
            <UserRoundIcon data-icon="inline-start" aria-hidden />
            Details
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect
            label="Assigned to"
            value={conversation.assigneeUserId ?? UNASSIGNED}
            onValueChange={assign}
            options={[{ value: UNASSIGNED, label: 'Unassigned' }, ...assignees]}
          />
          {closed ? (
            <Button variant="outline" size="sm" onClick={() => setStatus('OPEN')}>
              <RotateCcwIcon data-icon="inline-start" aria-hidden />
              Reopen
            </Button>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={() => setStatus('RESOLVED')}>
                <CheckCircle2Icon data-icon="inline-start" aria-hidden />
                Resolve
              </Button>
              <Button variant="outline" size="sm" onClick={() => setStatus('ARCHIVED')}>
                <ArchiveIcon data-icon="inline-start" aria-hidden />
                Archive
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              dispatch(conversationReadChanged({ crm, id: conversation.id, unread: true }))
              onBack()
            }}
          >
            <MailOpenIcon data-icon="inline-start" aria-hidden />
            Mark unread
          </Button>
        </div>
      </div>

      <Tabs defaultValue="messages" className="min-h-0 flex-1 gap-0">
        <div className="border-b px-4 py-2">
          <TabsList>
            <TabsTrigger value="messages">Messages ({messages.length})</TabsTrigger>
            <TabsTrigger value="notes">Internal notes ({conversation.notes.length})</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="messages" className="flex min-h-0 flex-1 flex-col">
          <ol
            className="flex max-h-[26rem] min-h-40 flex-1 flex-col gap-3 overflow-y-auto p-4"
            aria-label="Messages"
          >
            {messages.length === 0 && (
              <li className="text-muted-foreground text-sm">No messages in this conversation yet.</li>
            )}
            {messages.map((m) => (
              <MessageBubble key={m.id} message={m} email={email} />
            ))}
          </ol>
          {voicemail ? (
            <div className="border-t p-4 text-sm">
              <p className="text-muted-foreground">
                A voicemail or missed call cannot be answered by message. Call the contact back from your
                phone system.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3 border-t p-4">
              {block && (
                <Alert>
                  <AlertTitle>Sending is blocked for this contact</AlertTitle>
                  <AlertDescription>
                    {BLOCK_REASON_LABEL[block]}. A reply written here is recorded as blocked, not sent.
                  </AlertDescription>
                </Alert>
              )}
              {templates.length > 0 && (
                <FilterSelect
                  label="Insert a template"
                  value="NONE"
                  onValueChange={(id) => id !== 'NONE' && insertTemplate(id)}
                  options={[
                    { value: 'NONE', label: 'Insert a template' },
                    ...templates.map((t) => ({ value: t.id, label: t.name })),
                  ]}
                />
              )}
              {email && (
                <Input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  aria-label="Subject"
                  placeholder="Subject"
                />
              )}
              <Textarea
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value)
                  if (error) setError('')
                }}
                aria-label={email ? 'Email reply' : 'Text reply'}
                aria-invalid={error ? true : undefined}
                placeholder={email ? 'Write your reply' : 'Write a text'}
                rows={email ? 5 : 3}
              />
              {error && (
                <p role="alert" className="text-destructive text-sm">
                  {error}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-muted-foreground text-xs">
                  {draft.length} characters. Simulated: nothing is sent to the contact.
                </p>
                <Button onClick={send}>
                  <SendIcon data-icon="inline-start" aria-hidden />
                  Send {email ? 'email' : 'text'}
                </Button>
              </div>
            </div>
          )}
        </TabsContent>
        <TabsContent value="notes" className="flex flex-col gap-3 p-4">
          <ul className="flex flex-col gap-3" aria-label="Internal notes">
            {conversation.notes.length === 0 && (
              <li className="text-muted-foreground text-sm">No internal notes yet.</li>
            )}
            {conversation.notes.map((n) => (
              <li key={n.id} className="bg-muted rounded-lg p-3 text-sm">
                <p className="whitespace-pre-wrap">{n.body}</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {staffName(n.authorUserId)} · {formatDateTime(n.at)}
                </p>
              </li>
            ))}
          </ul>
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-label="Internal note"
            placeholder="Add a note only staff can see"
            rows={3}
          />
          <div className="flex justify-end">
            <Button variant="outline" onClick={addNote} disabled={!note.trim()}>
              Add note
            </Button>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
