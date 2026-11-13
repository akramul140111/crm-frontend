'use client'

import {
  ArchiveRestoreIcon,
  ArrowLeftIcon,
  CheckCircle2Icon,
  MailOpenIcon,
  ReplyIcon,
  RotateCcwIcon,
  SendIcon,
  StarIcon,
  Trash2Icon,
} from 'lucide-react'
import { useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { UNASSIGNED, type ConversationRow } from '@/features/super-admin/communication/inbox/inbox-model'
import { useThread } from '@/features/super-admin/communication/inbox/use-thread'
import { formatDateTime, initials } from '@/features/super-admin/communication/shared/format'
import { ConversationStatusBadge } from '@/features/super-admin/communication/shared/labels'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import type { CrmModule } from '@/lib/crm-module'
import { BLOCK_REASON_LABEL } from '@/mocks/communication/block-reasons'
import type { Message } from '@/mocks/communication/types'
import { cn } from '@/lib/utils'

function Mail({ message, contactName, to }: { message: Message; contactName: string; to: string }) {
  const inbound = message.direction === 'INBOUND'
  const blocked = message.status === 'BLOCKED'
  const failed = message.status === 'FAILED' || message.status === 'BOUNCED'
  const from = inbound ? contactName : staffName(message.authorUserId)
  return (
    <article
      className={cn('flex flex-col gap-3 rounded-xl border p-4', !inbound && 'bg-primary/5')}
      data-direction={message.direction}
    >
      <header className="flex items-start gap-3">
        <Avatar>
          <AvatarFallback className="bg-muted text-muted-foreground text-xs font-semibold">
            {initials(from)}
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="truncate text-sm font-semibold">{from}</p>
          <p className="text-muted-foreground truncate text-xs">To: {inbound ? to : contactName}</p>
        </div>
        <p className="text-muted-foreground shrink-0 text-xs">{formatDateTime(message.at)}</p>
      </header>
      <p className="text-sm break-words whitespace-pre-wrap">{message.body}</p>
      {(blocked || failed || message.simulated) && (
        <p className="text-muted-foreground text-xs">
          {message.simulated && !blocked && 'Simulated, not sent. '}
          {failed && (
            <span className="text-destructive">{message.status === 'BOUNCED' ? 'Bounced.' : 'Failed.'}</span>
          )}
          {blocked && message.blockReason && (
            <span className="text-destructive">Blocked: {BLOCK_REASON_LABEL[message.blockReason]}</span>
          )}
        </p>
      )}
    </article>
  )
}

/**
 * The right column of the email page: the sender and the actions (star, delete or restore, reply, mark unread), who has the
 * thread and its status, the subject as a heading, every email of the thread, a reply box, and the internal notes. Nothing
 * is ever sent.
 */
export function EmailReader({
  crm,
  row,
  onBack,
  onToggleStar,
}: {
  crm: CrmModule
  row: ConversationRow
  onBack: () => void
  onToggleStar: () => void
}) {
  const t = useThread({ crm, row, onBack })
  const { conversation, contact, messages } = t
  const [replying, setReplying] = useState(false)
  const starred = conversation.starred === true
  const deleted = conversation.status === 'ARCHIVED'
  const last = messages.at(-1)
  const to = t.inbox ? t.inbox.name : staffName(conversation.assigneeUserId)

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-slot="email-reader">
      <div className="flex items-start gap-3 border-b px-5 py-4">
        <Button
          variant="ghost"
          size="icon-sm"
          className="lg:hidden"
          onClick={onBack}
          aria-label="Back to the list"
        >
          <ArrowLeftIcon aria-hidden />
        </Button>
        <Avatar size="lg">
          <AvatarFallback className="bg-muted text-muted-foreground text-sm font-semibold">
            {initials(contact.fullName)}
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="truncate font-semibold">
            {contact.fullName}
            {last && (
              <span className="text-muted-foreground ml-2 text-sm font-normal">
                {formatDateTime(last.at)}
              </span>
            )}
          </p>
          <p className="text-muted-foreground truncate text-sm">
            To: <span className="text-primary">{to}</span> · {contact.email}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5" role="toolbar" aria-label="Email actions">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onToggleStar}
            aria-label={starred ? 'Remove the star' : 'Star'}
            aria-pressed={starred}
          >
            <StarIcon aria-hidden className={cn(starred && 'fill-warning text-warning')} />
          </Button>
          {t.canManage &&
            (deleted ? (
              <Button variant="ghost" size="icon-sm" onClick={() => t.setStatus('OPEN')} aria-label="Restore">
                <ArchiveRestoreIcon aria-hidden />
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => t.setStatus('ARCHIVED')}
                aria-label="Delete"
              >
                <Trash2Icon aria-hidden />
              </Button>
            ))}
          {t.canWork && !deleted && (
            <Button variant="ghost" size="icon-sm" onClick={() => setReplying(true)} aria-label="Reply">
              <ReplyIcon aria-hidden />
            </Button>
          )}
          {t.canManage && (
            <Button variant="ghost" size="icon-sm" onClick={t.markUnread} aria-label="Mark unread">
              <MailOpenIcon aria-hidden />
            </Button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-5 px-5 py-5">
          <div className="flex flex-wrap items-center gap-2">
            <ConversationStatusBadge status={conversation.status} />
            {t.canManage ? (
              <>
                <FilterSelect
                  label="Assigned to"
                  value={conversation.assigneeUserId ?? UNASSIGNED}
                  onValueChange={t.assign}
                  options={[{ value: UNASSIGNED, label: 'Unassigned' }, ...t.assignees]}
                />
                {!deleted &&
                  (conversation.status === 'RESOLVED' ? (
                    <Button variant="outline" size="sm" onClick={() => t.setStatus('OPEN')}>
                      <RotateCcwIcon data-icon="inline-start" aria-hidden />
                      Reopen
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => t.setStatus('RESOLVED')}>
                      <CheckCircle2Icon data-icon="inline-start" aria-hidden />
                      Resolve
                    </Button>
                  ))}
              </>
            ) : (
              <span className="text-muted-foreground text-sm">
                Assigned to {staffName(conversation.assigneeUserId)}. Your role can read this email but not
                answer it.
              </span>
            )}
          </div>

          <h2 className="font-heading text-2xl leading-tight break-words">
            {conversation.subject ?? 'No subject'}
          </h2>

          <div className="flex flex-col gap-3" role="list" aria-label="Messages">
            {messages.length === 0 && (
              <p className="text-muted-foreground text-sm">No messages in this thread yet.</p>
            )}
            {messages.map((m) => (
              <div role="listitem" key={m.id}>
                <Mail message={m} contactName={contact.fullName} to={to} />
              </div>
            ))}
          </div>

          {t.canWork && !deleted && (
            <div className="flex flex-col gap-3">
              {!replying ? (
                <div>
                  <Button variant="outline" onClick={() => setReplying(true)}>
                    <ReplyIcon data-icon="inline-start" aria-hidden />
                    Reply
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-3 rounded-xl border p-4">
                  {t.block && (
                    <Alert>
                      <AlertTitle>Sending is blocked for this contact</AlertTitle>
                      <AlertDescription>
                        {BLOCK_REASON_LABEL[t.block]}. A reply written here is recorded as blocked, not sent.
                      </AlertDescription>
                    </Alert>
                  )}
                  {t.templates.length > 0 && (
                    <FilterSelect
                      label="Insert a template"
                      value="NONE"
                      onValueChange={(id) => id !== 'NONE' && t.insertTemplate(id)}
                      options={[
                        { value: 'NONE', label: 'Insert a template' },
                        ...t.templates.map((x) => ({ value: x.id, label: x.name })),
                      ]}
                    />
                  )}
                  <Input
                    value={t.subject}
                    onChange={(e) => t.setSubject(e.target.value)}
                    aria-label="Subject"
                    placeholder="Subject"
                  />
                  <Textarea
                    value={t.draft}
                    onChange={(e) => {
                      t.setDraft(e.target.value)
                      if (t.error) t.setError('')
                    }}
                    aria-label="Email reply"
                    aria-invalid={t.error ? true : undefined}
                    placeholder="Write your reply"
                    rows={5}
                  />
                  {t.error && (
                    <p role="alert" className="text-destructive text-sm">
                      {t.error}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-muted-foreground text-xs">
                      {t.draft.length} characters. Simulated: nothing is sent to the contact.
                    </p>
                    <div className="flex gap-2">
                      <Button variant="ghost" onClick={() => setReplying(false)}>
                        Cancel
                      </Button>
                      <Button onClick={t.send}>
                        <SendIcon data-icon="inline-start" aria-hidden />
                        Send email
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <section aria-labelledby="email-notes" className="flex flex-col gap-3 border-t pt-5">
            <h3 id="email-notes" className="text-sm font-semibold">
              Internal notes ({conversation.notes.length})
            </h3>
            <ul className="flex flex-col gap-2" aria-label="Internal notes">
              {conversation.notes.length === 0 && (
                <li className="text-muted-foreground text-sm">No internal notes yet.</li>
              )}
              {conversation.notes.map((n) => (
                <li key={n.id} className="bg-warning/10 rounded-xl p-3 text-sm">
                  <p className="whitespace-pre-wrap">{n.body}</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {staffName(n.authorUserId)} · {formatDateTime(n.at)}
                  </p>
                </li>
              ))}
            </ul>
            {t.canManage && (
              <>
                <Textarea
                  value={t.note}
                  onChange={(e) => t.setNote(e.target.value)}
                  aria-label="Internal note"
                  placeholder="Add a note only staff can see"
                  rows={2}
                />
                <div className="flex justify-end">
                  <Button variant="outline" onClick={t.addNote} disabled={!t.note.trim()}>
                    Add note
                  </Button>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
