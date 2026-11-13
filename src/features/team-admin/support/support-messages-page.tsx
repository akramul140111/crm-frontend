'use client'

import { trendProps } from '@/lib/trend'
import {
  ArrowLeftIcon,
  InboxIcon,
  MailOpenIcon,
  MessageSquarePlusIcon,
  MessagesSquareIcon,
  MessageSquareReplyIcon,
} from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatAgo } from '@/features/super-admin/platform-control/shared/format'
import { isClosedStatus, snippet, type Thread } from '@/features/team-admin/support/support-model'
import {
  NewTicketDialog,
  ThreadView,
  TicketStatusBadge,
  supportCrumbs,
} from '@/features/team-admin/support/support-ui'
import { useTenantSupport, type TenantSupport } from '@/features/team-admin/support/use-tenant-support'
import { cn } from '@/lib/utils'

const SHOW = [
  { value: 'ALL', label: 'All conversations' },
  { value: 'UNREAD', label: 'Unread replies' },
  { value: 'WAITING', label: 'Waiting on you' },
  { value: 'OPEN', label: 'Still open' },
]

/**
 * The conversations with support (documentation 1.8 support and escalation access): the messages on every ticket in one
 * place, the newest first, with the unread replies marked. Pick a conversation to read it and reply; a message to support that
 * starts a new subject opens a ticket. Notes the support team keep for themselves are never shown here.
 */
export function SupportMessagesPage() {
  const support = useTenantSupport()
  if (!support) return <ComingSoonSkeleton />
  return <MessagesView support={support} />
}

function MessagesView({ support }: { support: TenantSupport }) {
  const { billing, threads } = support
  const { people } = billing
  const canCreate = people.can('support_ticket:create')
  const asked = useSearchParams().get('ticket')
  const [picked, setPicked] = useState<string | null | undefined>(asked ?? undefined)
  const [query, setQuery] = useState('')
  const [show, setShow] = useState('ALL')
  const [creating, setCreating] = useState(false)

  const waiting = threads.filter((t) => t.ticket.status === 'WAITING_ON_CUSTOMER')
  const listed = useMemo(
    () =>
      threads.filter((t) => {
        if (show === 'UNREAD' && t.unread === 0) return false
        if (show === 'WAITING' && t.ticket.status !== 'WAITING_ON_CUSTOMER') return false
        if (show === 'OPEN' && isClosedStatus(t.ticket.status)) return false
        const q = query.trim().toLowerCase()
        return (
          !q ||
          `${t.ticket.subject} ${t.ticket.id} ${t.messages.map((m) => m.body).join(' ')}`
            .toLowerCase()
            .includes(q)
        )
      }),
    [threads, show, query],
  )
  // Until a conversation is picked, the newest one shows on a wide screen and the list shows on a phone.
  const currentId = picked === undefined ? listed[0]?.ticket.id : picked
  const current = threads.find((t) => t.ticket.id === currentId) ?? null

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Support Message"
        description={`Every conversation ${people.tenantName} has with ${support.partnerName ?? 'the platform team'}, in one place. Unread replies are marked.`}
        crumbs={supportCrumbs(people, 'Support Message')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canCreate && (
            <Button onClick={() => setCreating(true)}>
              <MessageSquarePlusIcon data-icon="inline-start" aria-hidden />
              New message
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard
          label="Conversations"
          value={threads.length}
          hint="One for each ticket"
          icon={MessagesSquareIcon}
          {...trendProps(
            support.messages.map((m) => m.createdAt),
            support.now,
          )}
        />
        <StatCard
          label="Unread replies"
          value={support.unread}
          hint={support.unread === 0 ? 'You are up to date' : 'Support wrote and you have not read it'}
          icon={MailOpenIcon}
          valueClassName={support.unread > 0 ? 'text-primary' : undefined}
        />
        <StatCard
          label="Waiting on you"
          value={waiting.length}
          hint={waiting.length === 0 ? 'Nothing needs your answer' : 'Support asked you something'}
          icon={MessageSquareReplyIcon}
          valueClassName={waiting.length > 0 ? 'text-warning' : undefined}
        />
      </StatGrid>

      <Card className="grid min-h-[34rem] gap-0 overflow-hidden py-0 lg:grid-cols-[22rem_1fr]">
        <section
          aria-label="Conversations"
          className={cn(
            'flex min-h-0 flex-col border-b lg:border-r lg:border-b-0',
            picked !== undefined && picked !== null && 'hidden lg:flex',
          )}
        >
          <div className="flex flex-col gap-3 border-b p-3">
            <Field>
              <FieldLabel htmlFor="message-search" className="sr-only">
                Search messages
              </FieldLabel>
              <Input
                id="message-search"
                type="search"
                placeholder="Search messages"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </Field>
            <FilterSelect label="Show" value={show} onValueChange={setShow} options={SHOW} />
          </div>
          {listed.length === 0 ? (
            <div className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-sm">
              <InboxIcon aria-hidden className="size-8" />
              {threads.length === 0
                ? 'No conversation yet. Send a message to start one.'
                : 'No conversation matches.'}
            </div>
          ) : (
            <ul className="flex flex-1 flex-col overflow-y-auto" aria-label="Conversation list">
              {listed.map((t) => (
                <li key={t.ticket.id}>
                  <ThreadRow
                    thread={t}
                    support={support}
                    active={t.ticket.id === currentId}
                    onPick={() => setPicked(t.ticket.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-label="Conversation"
          className={cn(
            'flex min-h-0 flex-col gap-4 p-4',
            (picked === undefined || picked === null) && 'hidden lg:flex',
          )}
        >
          {current ? (
            <>
              <div className="flex items-start gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  className="lg:hidden"
                  aria-label="Back to the conversations"
                  onClick={() => setPicked(null)}
                >
                  <ArrowLeftIcon aria-hidden />
                </Button>
                <h2 className="text-lg font-semibold">{current.ticket.subject}</h2>
              </div>
              <ThreadView key={current.ticket.id} support={support} thread={current} canReply={canCreate} />
            </>
          ) : (
            <div className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-2 text-sm">
              <MessagesSquareIcon aria-hidden className="size-8" />
              Pick a conversation to read it.
            </div>
          )}
        </section>
      </Card>

      <NewTicketDialog
        support={support}
        open={creating}
        onClose={() => setCreating(false)}
        onOpened={(id) => setPicked(id)}
      />
    </div>
  )
}

function ThreadRow({
  thread,
  support,
  active,
  onPick,
}: {
  thread: Thread
  support: TenantSupport
  active: boolean
  onPick: () => void
}) {
  const { ticket, last, unread } = thread
  const fromUs = last ? support.isOurs(last.authorUserId) : false
  return (
    <button
      type="button"
      onClick={onPick}
      aria-current={active ? 'true' : undefined}
      aria-label={`${ticket.subject}${unread > 0 ? `, ${unread} unread` : ''}`}
      className={cn(
        'hover:bg-muted/60 flex w-full flex-col gap-1 border-b px-4 py-3 text-left transition-colors',
        active && 'bg-muted',
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <span className={cn('line-clamp-2 text-sm', unread > 0 ? 'font-semibold' : 'font-medium')}>
          {ticket.subject}
        </span>
        {unread > 0 && (
          <Badge className="shrink-0" aria-hidden>
            {unread}
          </Badge>
        )}
      </span>
      {last && (
        <span className="text-muted-foreground line-clamp-2 text-xs">
          {fromUs ? 'You: ' : 'Support: '}
          {snippet(last.body)}
        </span>
      )}
      <span className="flex items-center justify-between gap-2 pt-0.5">
        <TicketStatusBadge status={ticket.status} />
        <span className="text-muted-foreground text-xs">{formatAgo(ticket.lastActivityAt, support.now)}</span>
      </span>
    </button>
  )
}
