'use client'

import { trendProps } from '@/lib/trend'
import {
  ClockAlertIcon,
  EyeIcon,
  HourglassIcon,
  MessageSquareReplyIcon,
  PlusIcon,
  TicketIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDate } from '@/features/super-admin/platform-control/shared/format'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import {
  CATEGORY_LABEL,
  PRIORITY_LABEL,
  STATUS_LABEL,
  averageFirstResponse,
  handlerLabel,
  isClosedStatus,
  minutesText,
  slaState,
} from '@/features/team-admin/support/support-model'
import {
  NewTicketDialog,
  PriorityBadge,
  TicketStatusBadge,
  ThreadView,
  supportCrumbs,
} from '@/features/team-admin/support/support-ui'
import { useTenantSupport, type TenantSupport } from '@/features/team-admin/support/use-tenant-support'
import { TICKET_CATEGORIES, type TicketRecord } from '@/redux/team-admin/support-slice'

const PAGE = 12
const ACTIVE = 'ACTIVE'

/**
 * The organization's support tickets (documentation 1.8 support and escalation access): who asked, how urgent it is, who is
 * handling it, how long they have to answer, and the conversation. A Team Admin opens a ticket and replies; the platform's
 * staff assign, answer and resolve, so a ticket's status and owner are theirs to change.
 */
export function SupportTicketsPage() {
  const support = useTenantSupport()
  if (!support) return <ComingSoonSkeleton />
  return <TicketsView support={support} />
}

function TicketsView({ support }: { support: TenantSupport }) {
  const { billing, tickets, threads, now } = support
  const { people } = billing
  const canCreate = people.can('support_ticket:create')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState(ACTIVE)
  const [priority, setPriority] = useState(ALL)
  const [category, setCategory] = useState(ALL)
  const [shown, setShown] = useState(PAGE)
  const [open, setOpen] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const active = tickets.filter((t) => !isClosedStatus(t.status))
  const waiting = tickets.filter((t) => t.status === 'WAITING_ON_CUSTOMER')
  const overdue = active.filter((t) => slaState(t, now).kind === 'OVERDUE')
  const average = averageFirstResponse(tickets)
  const unreadOf = (id: string) => threads.find((t) => t.ticket.id === id)?.unread ?? 0

  const rows = useMemo(
    () =>
      tickets
        .filter((t) => {
          if (status === ACTIVE ? isClosedStatus(t.status) : status !== ALL && t.status !== status)
            return false
          if (priority !== ALL && t.priority !== priority) return false
          if (category !== ALL && t.category !== category) return false
          const q = query.trim().toLowerCase()
          return !q || `${t.subject} ${t.id}`.toLowerCase().includes(q)
        })
        .sort(
          (a, b) => Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt) || b.id.localeCompare(a.id),
        ),
    [tickets, status, priority, category, query],
  )
  const filtersOn = query !== '' || status !== ACTIVE || priority !== ALL || category !== ALL
  const reset = () => {
    setQuery('')
    setStatus(ACTIVE)
    setPriority(ALL)
    setCategory(ALL)
    setShown(PAGE)
  }
  const thread = threads.find((t) => t.ticket.id === open) ?? null

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Support Tickets"
        description={`The questions and problems ${people.tenantName} has raised with ${support.partnerName ?? 'the platform team'}, and where each stands.`}
        crumbs={supportCrumbs(people, 'Support Tickets')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canCreate && (
            <Button onClick={() => setCreating(true)}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              Open a ticket
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard
          label="Open tickets"
          value={active.length}
          hint={`${tickets.length} in all`}
          icon={TicketIcon}
          {...trendProps(
            tickets.map((t) => t.openedAt),
            now,
            { lowerIsBetter: true },
          )}
        />
        <StatCard
          label="Waiting on you"
          value={waiting.length}
          hint={waiting.length === 0 ? 'Nothing needs your answer' : 'Support asked you something'}
          icon={MessageSquareReplyIcon}
          valueClassName={waiting.length > 0 ? 'text-warning' : undefined}
        />
        <StatCard
          label="Past their time"
          value={overdue.length}
          hint={overdue.length === 0 ? 'All answered in time' : 'Open tickets with no answer by the due time'}
          icon={ClockAlertIcon}
          valueClassName={overdue.length > 0 ? 'text-destructive' : undefined}
        />
        <StatCard
          label="First answer"
          value={minutesText(average)}
          hint="Average, over all tickets"
          icon={HourglassIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Tickets</CardTitle>
          <CardDescription>
            The newest activity first. Open a ticket to read the conversation and reply.
          </CardDescription>
          <div className="flex flex-wrap items-end gap-3 pt-2">
            <Field className="w-full sm:w-64">
              <FieldLabel htmlFor="ticket-search">Search</FieldLabel>
              <Input
                id="ticket-search"
                placeholder="Subject or ticket number"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setShown(PAGE)
                }}
              />
            </Field>
            <FilterSelect
              label="Status"
              value={status}
              onValueChange={(v) => {
                setStatus(v)
                setShown(PAGE)
              }}
              options={[
                { value: ACTIVE, label: 'Still open' },
                { value: ALL, label: 'Every status' },
                ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label })),
              ]}
            />
            <FilterSelect
              label="Priority"
              value={priority}
              onValueChange={(v) => {
                setPriority(v)
                setShown(PAGE)
              }}
              allLabel="Any priority"
              options={Object.entries(PRIORITY_LABEL).map(([value, label]) => ({ value, label }))}
            />
            <FilterSelect
              label="About"
              value={category}
              onValueChange={(v) => {
                setCategory(v)
                setShown(PAGE)
              }}
              allLabel="Anything"
              options={TICKET_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))}
            />
            {filtersOn && (
              <Button variant="ghost" onClick={reset}>
                Reset
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <MiniTable<TicketRecord>
            caption="Support tickets"
            rows={rows.slice(0, shown)}
            getKey={(t) => t.id}
            empty={tickets.length === 0 ? 'No ticket has been opened yet.' : 'No ticket matches.'}
            columns={[
              {
                header: 'Ticket',
                cell: (t) => (
                  <span className="flex min-w-48 flex-col">
                    <span className="flex items-center gap-2 font-medium">
                      {t.subject}
                      {unreadOf(t.id) > 0 && (
                        <span
                          role="img"
                          aria-label="New reply"
                          className="bg-primary inline-block size-2 shrink-0 rounded-full"
                        />
                      )}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {t.id} · {CATEGORY_LABEL[t.category] ?? t.category}
                    </span>
                  </span>
                ),
              },
              { header: 'Priority', cell: (t) => <PriorityBadge priority={t.priority} /> },
              { header: 'Status', cell: (t) => <TicketStatusBadge status={t.status} /> },
              { header: 'Opened by', cell: (t) => support.nameOf(t.openedByUserId) },
              {
                header: 'With',
                cell: (t) => (
                  <span className="flex flex-col">
                    {handlerLabel(t.escalationLevel, support.partnerName)}
                    <span className="text-muted-foreground text-xs">
                      {support.nameOf(t.assignedToUserId)}
                    </span>
                  </span>
                ),
              },
              { header: 'Opened', cell: (t) => formatDate(t.openedAt), className: 'whitespace-nowrap' },
              {
                header: 'Answer time',
                cell: (t) => {
                  const sla = slaState(t, now)
                  return <StatusBadge tone={sla.tone}>{sla.text}</StatusBadge>
                },
              },
              {
                header: 'Action',
                cell: (t) => (
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={`Open ticket ${t.id}`}
                    onClick={() => setOpen(t.id)}
                  >
                    <EyeIcon data-icon="inline-start" aria-hidden />
                    Open
                  </Button>
                ),
              },
            ]}
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-muted-foreground text-sm">
              Showing {Math.min(shown, rows.length)} of {rows.length}
            </p>
            {shown < rows.length && (
              <Button variant="outline" onClick={() => setShown((n) => n + PAGE)}>
                Show more
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Sheet open={thread !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-xl">
          {thread && (
            <>
              <SheetHeader>
                <SheetTitle>{thread.ticket.subject}</SheetTitle>
                <SheetDescription>Conversation with support</SheetDescription>
              </SheetHeader>
              <div className="px-4 pb-6">
                <ThreadView support={support} thread={thread} canReply={canCreate} />
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      <NewTicketDialog
        support={support}
        open={creating}
        onClose={() => setCreating(false)}
        onOpened={(id) => setOpen(id)}
      />
    </div>
  )
}
