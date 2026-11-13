'use client'

import { PaperclipIcon, SendIcon, XIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { notify } from '@/components/admin/notify'
import { StatusBadge } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import { formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import {
  CATEGORY_LABEL,
  PRIORITY_HELP,
  PRIORITY_LABEL,
  PRIORITY_TONE,
  STATUS_LABEL,
  STATUS_TONE,
  addAttachments,
  formErrors,
  formatSize,
  handlerLabel,
  replySchema,
  slaHoursText,
  slaState,
  ticketSchema,
  toAttachment,
  type Thread,
} from '@/features/team-admin/support/support-model'
import type { TenantSupport } from '@/features/team-admin/support/use-tenant-support'
import { peopleCrumbs, type TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  MAX_ATTACHMENTS,
  MAX_BODY,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  messageSent,
  nextTicketId,
  selectSupportState,
  threadRead,
  ticketOpened,
  type Attachment,
  type MessageRecord,
  type TicketCategory,
  type TicketPriority,
} from '@/redux/team-admin/support-slice'
import { cn } from '@/lib/utils'

/** The crumbs of a Help & Support page. */
export const supportCrumbs = (people: TenantPeople, page: string) => [
  ...peopleCrumbs(people.crm, page).slice(0, 1),
  { label: 'Help & Support' },
  { label: page },
]

export const TicketStatusBadge = ({ status }: { status: string }) => (
  <StatusBadge tone={STATUS_TONE[status] ?? 'neutral'}>{STATUS_LABEL[status] ?? status}</StatusBadge>
)
export const PriorityBadge = ({ priority }: { priority: string }) => (
  <StatusBadge tone={PRIORITY_TONE[priority] ?? 'neutral'}>
    {PRIORITY_LABEL[priority] ?? priority}
  </StatusBadge>
)

/** Two letters for a person's avatar. */
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')

/** The files chosen for a message: shown as chips, with what was refused. Only the name and size are kept; nothing is uploaded. */
export function AttachmentPicker({
  value,
  onChange,
  disabled,
}: {
  value: Attachment[]
  onChange: (next: Attachment[]) => void
  disabled?: boolean
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || value.length >= MAX_ATTACHMENTS}
          onClick={() => input.current?.click()}
        >
          <PaperclipIcon data-icon="inline-start" aria-hidden />
          Attach files
        </Button>
        <input
          ref={input}
          id={id}
          type="file"
          multiple
          className="sr-only"
          aria-label="Choose files"
          tabIndex={-1}
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []).map(toAttachment)
            const { list, refused } = addAttachments(value, picked)
            onChange(list)
            setProblem(refused[0] ?? null)
            e.target.value = ''
          }}
        />
        <span className="text-muted-foreground text-xs">Up to {MAX_ATTACHMENTS} files of 25 MB.</span>
      </div>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Attached files">
          {value.map((a) => (
            <li key={`${a.name}-${a.sizeKb}`}>
              <Badge variant="secondary" className="gap-1.5 py-1">
                <PaperclipIcon aria-hidden className="size-3" />
                {a.name} <span className="text-muted-foreground">{formatSize(a.sizeKb)}</span>
                <button
                  type="button"
                  className="hover:text-destructive -mr-1 rounded"
                  aria-label={`Remove ${a.name}`}
                  onClick={() => onChange(value.filter((x) => x !== a))}
                >
                  <XIcon aria-hidden className="size-3" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      {problem && (
        <p role="alert" className="text-destructive text-xs">
          {problem}
        </p>
      )}
    </div>
  )
}

/** One message of a conversation: who wrote it, when, what, and the files with it. */
export function MessageBubble({ message, support }: { message: MessageRecord; support: TenantSupport }) {
  const mine = support.isOurs(message.authorUserId)
  const name = support.nameOf(message.authorUserId)
  const you = message.authorUserId === support.billing.people.actorId
  return (
    <li className={cn('flex gap-3', mine && 'flex-row-reverse')}>
      <span
        aria-hidden
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
          mine ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground',
        )}
      >
        {initialsOf(name)}
      </span>
      <div className={cn('flex max-w-[85%] min-w-0 flex-col gap-1', mine && 'items-end')}>
        <p className="text-muted-foreground text-xs">
          <span className="text-foreground font-medium">{you ? 'You' : name}</span>
          {!mine && ' · support'} · {formatDateTime(message.createdAt)}
        </p>
        <div
          className={cn(
            'rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap',
            mine ? 'bg-primary/10 rounded-tr-sm' : 'bg-muted rounded-tl-sm',
          )}
        >
          {message.body}
        </div>
        {message.attachments.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Files with this message">
            {message.attachments.map((a) => (
              <li key={a.name}>
                <Badge variant="outline" className="gap-1.5 font-normal">
                  <PaperclipIcon aria-hidden className="size-3" />
                  {a.name} <span className="text-muted-foreground">{formatSize(a.sizeKb)}</span>
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  )
}

/**
 * The conversation on a ticket with a place to reply. Opening it marks what support wrote as read. A resolved ticket takes a
 * reply and is reopened by it; a closed one takes none.
 */
export function ThreadView({
  support,
  thread,
  canReply,
}: {
  support: TenantSupport
  thread: Thread
  canReply: boolean
}) {
  const { ticket } = thread
  const dispatch = useAppDispatch()
  const people = support.billing.people
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<Attachment[]>([])
  const [tried, setTried] = useState(false)
  const errors = formErrors(replySchema, { body })
  const closed = ticket.status === 'CLOSED'
  const end = useRef<HTMLLIElement>(null)

  useEffect(() => {
    if (thread.unread > 0) dispatch(threadRead({ ticketId: ticket.id, tenantId: people.tenantId }))
  }, [thread.unread, ticket.id, people.tenantId, dispatch])
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' })
  }, [thread.messages.length])

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (errors.body || !canReply || closed) return
    dispatch(
      messageSent({
        ticketId: ticket.id,
        tenantId: people.tenantId,
        byUserId: people.actorId,
        at: communicationNowIso(),
        body,
        attachments: files,
      }),
    )
    notify.success(
      ticket.status === 'RESOLVED' ? 'Ticket reopened' : 'Message sent',
      'Support sees it in this session only: nothing is emailed.',
    )
    setBody('')
    setFiles([])
    setTried(false)
  }

  const sla = slaState(ticket, support.now)
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <TicketStatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
          <Badge variant="secondary">{CATEGORY_LABEL[ticket.category] ?? ticket.category}</Badge>
        </div>
        <p className="text-muted-foreground text-xs">
          {ticket.id} · opened {formatDateTime(ticket.openedAt)} by {support.nameOf(ticket.openedByUserId)} ·
          with {handlerLabel(ticket.escalationLevel, support.partnerName)}
          {ticket.assignedToUserId ? ` (${support.nameOf(ticket.assignedToUserId)})` : ''}
        </p>
        <p className={cn('text-xs', sla.kind === 'OVERDUE' ? 'text-destructive' : 'text-muted-foreground')}>
          {sla.text}
        </p>
      </div>
      <ol className="flex flex-col gap-4" aria-label={`Messages on ${ticket.subject}`}>
        {thread.messages.map((m) => (
          <MessageBubble key={m.id} message={m} support={support} />
        ))}
        <li ref={end} aria-hidden />
      </ol>
      {closed ? (
        <p className="bg-muted text-muted-foreground rounded-xl p-3 text-sm">
          This ticket is closed. Open a new ticket if the problem comes back.
        </p>
      ) : canReply ? (
        <form onSubmit={send} noValidate className="flex flex-col gap-3 border-t pt-4" aria-label="Reply">
          <Field data-invalid={tried && errors.body ? true : undefined}>
            <FieldLabel htmlFor={`reply-${ticket.id}`}>
              {ticket.status === 'RESOLVED' ? 'Reply to reopen this ticket' : 'Reply'}
            </FieldLabel>
            <Textarea
              id={`reply-${ticket.id}`}
              rows={3}
              value={body}
              maxLength={MAX_BODY}
              aria-invalid={tried && errors.body ? true : undefined}
              placeholder={
                ticket.status === 'WAITING_ON_CUSTOMER'
                  ? 'Support is waiting for your answer…'
                  : 'Write to support…'
              }
              onChange={(e) => setBody(e.target.value)}
            />
            {tried && errors.body && <FieldError>{errors.body}</FieldError>}
          </Field>
          <AttachmentPicker value={files} onChange={setFiles} />
          <div className="flex items-center justify-between gap-3">
            <p className="text-muted-foreground text-xs">
              {body.length}/{MAX_BODY}
            </p>
            <Button type="submit">
              <SendIcon data-icon="inline-start" aria-hidden />
              {ticket.status === 'RESOLVED' ? 'Reopen with reply' : 'Send reply'}
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-muted-foreground text-sm">You can read this conversation but not reply to it.</p>
      )}
    </div>
  )
}

/** Asks what is wrong and how urgent it is, and opens the ticket. The platform has until a time that depends on the priority. */
export function NewTicketDialog({
  support,
  open,
  onClose,
  onOpened,
}: {
  support: TenantSupport
  open: boolean
  onClose: () => void
  onOpened: (ticketId: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {open && <NewTicketForm support={support} onClose={onClose} onOpened={onOpened} />}
      </DialogContent>
    </Dialog>
  )
}

function NewTicketForm({
  support,
  onClose,
  onOpened,
}: {
  support: TenantSupport
  onClose: () => void
  onOpened: (ticketId: string) => void
}) {
  const people = support.billing.people
  const dispatch = useAppDispatch()
  const state = useAppSelector(selectSupportState)
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState<TicketCategory | ''>('')
  const [priority, setPriority] = useState<TicketPriority>('NORMAL')
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<Attachment[]>([])
  const [tried, setTried] = useState(false)
  const errors = formErrors(ticketSchema, { subject, category, priority, body })
  const duplicate = support.tickets.some(
    (t) =>
      t.status !== 'RESOLVED' &&
      t.status !== 'CLOSED' &&
      t.subject.trim().toLowerCase() === subject.trim().toLowerCase(),
  )
  const show = (k: string) => (tried ? errors[k] : undefined)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (Object.keys(errors).length > 0) return
    if (duplicate) return
    const id = nextTicketId(state.tickets)
    dispatch(
      ticketOpened({
        tenantId: people.tenantId,
        resellerId: support.billing.sub?.resellerId ?? null,
        byUserId: people.actorId,
        at: communicationNowIso(),
        subject,
        category: category as TicketCategory,
        priority,
        body,
        attachments: files,
      }),
    )
    onOpened(id)
    notify.success(
      'Ticket opened',
      `Support has ${slaHoursText(priority)} to answer. You will see the reply here.`,
    )
    onClose()
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Open a support ticket</DialogTitle>
        <DialogDescription>
          Tell {support.partnerName ?? 'the platform team'} what is wrong. Include what you did and what you
          expected.
        </DialogDescription>
      </DialogHeader>
      <Field data-invalid={show('subject') || (tried && duplicate) ? true : undefined}>
        <FieldLabel htmlFor="ticket-subject">Subject</FieldLabel>
        <Input
          id="ticket-subject"
          value={subject}
          maxLength={120}
          aria-invalid={show('subject') ? true : undefined}
          onChange={(e) => setSubject(e.target.value)}
        />
        {show('subject') && <FieldError>{errors.subject}</FieldError>}
        {tried && !errors.subject && duplicate && (
          <FieldError>A ticket with this subject is still open. Reply on it instead.</FieldError>
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={show('category') ? true : undefined}>
          <FieldLabel htmlFor="ticket-category">What is it about?</FieldLabel>
          <NativeSelect
            id="ticket-category"
            className="w-full"
            value={category}
            onChange={(e) => setCategory(e.target.value as TicketCategory | '')}
          >
            <NativeSelectOption value="">Choose one</NativeSelectOption>
            {TICKET_CATEGORIES.map((c) => (
              <NativeSelectOption key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {show('category') && <FieldError>{errors.category}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="ticket-priority">How urgent?</FieldLabel>
          <NativeSelect
            id="ticket-priority"
            className="w-full"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TicketPriority)}
          >
            {TICKET_PRIORITIES.map((p) => (
              <NativeSelectOption key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <p className="text-muted-foreground text-xs">
            {PRIORITY_HELP[priority]} Answer within {slaHoursText(priority)}.
          </p>
        </Field>
      </div>
      <Field data-invalid={show('body') ? true : undefined}>
        <FieldLabel htmlFor="ticket-body">What happened?</FieldLabel>
        <Textarea
          id="ticket-body"
          rows={5}
          value={body}
          maxLength={MAX_BODY}
          aria-invalid={show('body') ? true : undefined}
          onChange={(e) => setBody(e.target.value)}
        />
        {show('body') && <FieldError>{errors.body}</FieldError>}
      </Field>
      <AttachmentPicker value={files} onChange={setFiles} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Open ticket</Button>
      </DialogFooter>
    </form>
  )
}
