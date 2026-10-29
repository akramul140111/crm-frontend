'use client'

import { ArrowLeftIcon, CircleDotIcon, MessagesSquareIcon, PaperclipIcon, SendIcon } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import { clip, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { formatAgo, formatDateTime, initials } from '@/features/super-admin/communication/shared/format'
import {
  PriorityBadge,
  TicketStatusBadge,
  requesterName,
  statusOptions,
  tenantOf,
} from '@/features/super-admin/support/support-parts'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'
import { cn } from '@/lib/utils'
import { messageRows, ticketRows, type TicketMessageRow, type TicketRow } from '@/mocks/admin-ops/support'

interface ThreadRow {
  ticket: TicketRow
  messages: TicketMessageRow[]
  last: TicketMessageRow | undefined
  unread: number
}

/**
 * Support messages: the conversation on each support ticket, newest first. Common to both CRMs. A reply or an internal
 * note is added to this tab only: no email, text or notification is sent, and attachments are shown as metadata.
 */
export function SupportMessagesPage({ crm }: { crm: CrmModule }) {
  const tickets = useCollection<TicketRow>('support-tickets', ticketRows)
  const messages = useCollection<TicketMessageRow>('support-messages', messageRows)
  const paramTicket = useSearchParams().get('ticket')
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [draft, setDraft] = useState('')
  const [internal, setInternal] = useState(false)
  const [error, setError] = useState('')

  const threads = useMemo<ThreadRow[]>(() => {
    const out: ThreadRow[] = []
    for (const ticket of tickets.rows) {
      const list = messages.rows
        .filter((m) => m.ticketId === ticket.id)
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
      if (list.length === 0) continue
      out.push({
        ticket,
        messages: list,
        last: list.at(-1),
        unread: list.filter((m) => !m.read && !m.isInternal).length,
      })
    }
    return out.sort((a, b) => Date.parse(b.last?.createdAt ?? '') - Date.parse(a.last?.createdAt ?? ''))
  }, [tickets.rows, messages.rows])
  const table = useTableState({
    rows: threads,
    searchText: (t) =>
      `${t.ticket.subject} ${requesterName(t.ticket)} ${tenantOf(t.ticket)} ${t.messages.map((m) => m.body).join(' ')}`,
    filterPredicates: {
      status: (t: ThreadRow, v: string) => t.ticket.status === v,
      read: (t: ThreadRow, v: string) => (v === 'UNREAD' ? t.unread > 0 : t.unread === 0),
    },
    initialFilters: { status: ALL, read: ALL } as Record<string, string>,
    sortValues: {},
    pageSize: 6,
  })
  const selectedId = picked === undefined ? paramTicket : picked
  const selected = threads.find((t) => t.ticket.id === selectedId) ?? null

  const open = (t: ThreadRow) => {
    setPicked(t.ticket.id)
    setDraft('')
    setError('')
    for (const m of t.messages) if (!m.read) messages.patch(m.id, { read: true })
  }
  const send = () => {
    if (!selected) return
    if (!draft.trim()) {
      setError('Write a message before sending.')
      return
    }
    messages.add({
      id: messages.nextId('ticket_message'),
      ticketId: selected.ticket.id,
      authorUserId: messages.actingUserId,
      body: draft.trim(),
      isInternal: internal,
      createdAt: messages.now(),
      read: true,
      attachments: [],
      simulated: true,
    })
    notify.success(
      internal ? 'Internal note added' : 'Reply recorded (simulated)',
      internal ? 'Only staff can see it.' : 'Nothing was sent: no email or notification is connected.',
    )
    setDraft('')
    setError('')
  }

  const unreadTotal = threads.reduce((n, t) => n + (t.unread > 0 ? 1 : 0), 0)
  const { rows, from, to, total, page, pageCount } = table.result

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Support Messages"
        description="The conversation on every support ticket in one place. Common to both CRMs. Replies are local: nothing is emailed, texted or sent as a notification."
        crumbs={sectionCrumbs(crm, 'Support', 'Support Messages')}
        badge={<CrmBadge crm={crm} />}
      />
      <StatGrid>
        <StatCard
          label="Conversations"
          value={threads.length}
          hint="Tickets with messages"
          icon={MessagesSquareIcon}
        />
        <StatCard
          label="Unread"
          value={unreadTotal}
          hint="A customer message nobody read"
          icon={CircleDotIcon}
        />
        <StatCard
          label="Messages"
          value={messages.rows.length}
          hint="Customer, staff and internal"
          icon={SendIcon}
        />
        <StatCard
          label="Internal notes"
          value={messages.rows.filter((m) => m.isInternal).length}
          hint="Staff only"
          icon={PaperclipIcon}
        />
      </StatGrid>
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search conversations"
        searchPlaceholder="Search by subject, person or message"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Ticket status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={statusOptions}
        />
        <FilterSelect
          label="Read state"
          value={table.filters.read}
          onValueChange={(v) => table.setFilter('read', v)}
          allLabel="Read and unread"
          options={[
            { value: 'UNREAD', label: 'Unread' },
            { value: 'READ', label: 'Read' },
          ]}
        />
      </FilterBar>
      <Card className="grid min-h-[30rem] grid-cols-[minmax(0,1fr)] gap-0 overflow-hidden py-0 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
        <div
          className={cn(
            'flex min-h-0 min-w-0 flex-col border-b lg:border-r lg:border-b-0',
            selected ? 'hidden lg:flex' : 'flex',
          )}
        >
          {rows.length === 0 ? (
            <div className="p-4">
              <EmptyResults
                icon={MessagesSquareIcon}
                title="No conversations match"
                description="Nothing matches the search and filters."
                onReset={table.isFiltered ? table.reset : undefined}
              />
            </div>
          ) : (
            <ul className="flex flex-1 flex-col divide-y" aria-label="Support conversations">
              {rows.map((t) => (
                <li key={t.ticket.id}>
                  <button
                    type="button"
                    onClick={() => open(t)}
                    aria-current={t.ticket.id === selectedId ? 'true' : undefined}
                    className={cn(
                      'hover:bg-muted/60 focus-visible:ring-ring flex w-full items-start gap-3 p-3 text-left outline-none focus-visible:ring-2',
                      t.ticket.id === selectedId && 'bg-muted',
                    )}
                  >
                    <span
                      aria-hidden
                      className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-full text-xs font-medium"
                    >
                      {initials(requesterName(t.ticket))}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className={cn('truncate text-sm', t.unread > 0 && 'font-semibold')}>
                          {t.ticket.subject}
                        </span>
                        <span className="text-muted-foreground shrink-0 text-xs">
                          {t.last ? formatAgo(t.last.createdAt) : ''}
                        </span>
                      </span>
                      <span className="text-muted-foreground truncate text-xs">
                        {requesterName(t.ticket)} · {t.last ? clip(t.last.body, 60) : ''}
                      </span>
                      <span className="flex flex-wrap items-center gap-2">
                        <TicketStatusBadge value={t.ticket.status} />
                        {t.unread > 0 && (
                          <span className="bg-primary size-2 rounded-full" role="img" aria-label="Unread" />
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="border-t p-3">
            <TablePagination
              page={page}
              pageCount={pageCount}
              total={total}
              from={from}
              to={to}
              noun="conversations"
              onPageChange={table.setPage}
            />
          </div>
        </div>
        <div className={cn('min-h-0 min-w-0 flex-col', selected ? 'flex' : 'hidden lg:flex')}>
          {selected ? (
            <>
              <div className="flex flex-col gap-2 border-b p-4">
                <div className="flex items-start gap-2">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="lg:hidden"
                    onClick={() => setPicked(null)}
                    aria-label="Back to the list"
                  >
                    <ArrowLeftIcon aria-hidden />
                  </Button>
                  <div className="flex min-w-0 flex-col gap-1">
                    <h2 className="truncate text-lg">{selected.ticket.subject}</h2>
                    <p className="text-muted-foreground text-sm">
                      {requesterName(selected.ticket)} · {tenantOf(selected.ticket)} · {selected.ticket.id}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <TicketStatusBadge value={selected.ticket.status} />
                      <PriorityBadge value={selected.ticket.priority} />
                    </div>
                  </div>
                </div>
              </div>
              <ol
                className="flex max-h-[24rem] min-h-40 flex-1 flex-col gap-3 overflow-y-auto p-4"
                aria-label="Messages"
              >
                {selected.messages.map((m) => {
                  const customer = m.authorUserId === selected.ticket.openedByUserId
                  return (
                    <li
                      key={m.id}
                      className={cn('flex flex-col gap-1', customer ? 'items-start' : 'items-end')}
                      data-internal={m.isInternal || undefined}
                    >
                      <div
                        className={cn(
                          'max-w-[85%] rounded-xl px-3 py-2 text-sm break-words whitespace-pre-wrap',
                          m.isInternal
                            ? 'border border-dashed bg-transparent'
                            : customer
                              ? 'bg-muted'
                              : 'bg-primary text-primary-foreground',
                        )}
                      >
                        {m.body}
                      </div>
                      {m.attachments.length > 0 && (
                        <ul className="flex flex-wrap gap-1" aria-label="Attachments (metadata only)">
                          {m.attachments.map((a) => (
                            <li key={a.name}>
                              <Badge variant="outline">
                                <PaperclipIcon aria-hidden data-icon="inline-start" />
                                {a.name} · {a.sizeKb} KB
                              </Badge>
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className="text-muted-foreground flex flex-wrap gap-x-2 text-xs">
                        <span>{userName(m.authorUserId)}</span>
                        <span>{formatDateTime(m.createdAt)}</span>
                        {m.isInternal && <span>Internal note, staff only</span>}
                        {!customer && !m.isInternal && (
                          <span>{m.simulated ? 'Local only, not sent' : 'Delivered (mock)'}</span>
                        )}
                        {customer && <span>{m.read ? 'Read' : 'Unread'}</span>}
                      </p>
                    </li>
                  )
                })}
              </ol>
              <div className="flex flex-col gap-3 border-t p-4">
                <Textarea
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value)
                    if (error) setError('')
                  }}
                  aria-label="Reply"
                  aria-invalid={error ? true : undefined}
                  placeholder={internal ? 'Write an internal note' : 'Write a reply'}
                  rows={3}
                />
                {error && (
                  <p role="alert" className="text-destructive text-sm">
                    {error}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={internal}
                      onCheckedChange={(c) => setInternal(c === true)}
                      aria-label="Internal note"
                    />
                    Internal note (staff only)
                  </label>
                  <Button onClick={send}>
                    <SendIcon data-icon="inline-start" aria-hidden />
                    {internal ? 'Add note' : 'Send reply'}
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="grid flex-1 place-items-center p-8 text-center">
              <div className="flex max-w-xs flex-col items-center gap-2">
                <MessagesSquareIcon aria-hidden className="text-muted-foreground size-8" />
                <p className="font-medium">Choose a conversation</p>
                <p className="text-muted-foreground text-sm">
                  Pick a ticket from the list to read its messages and reply.
                </p>
              </div>
            </div>
          )}
        </div>
      </Card>
    </div>
  )
}
