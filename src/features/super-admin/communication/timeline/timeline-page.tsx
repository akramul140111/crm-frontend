'use client'

import {
  CalendarCheckIcon,
  HistoryIcon,
  MailIcon,
  MessageSquareTextIcon,
  PhoneIcon,
  ShieldCheckIcon,
  StickyNoteIcon,
  UserRoundCogIcon,
  VoicemailIcon,
  WorkflowIcon,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { communicationCrumbs } from '@/features/super-admin/communication/shared/crumbs'
import {
  DateRangeFilter,
  EMPTY_RANGE,
  inRange,
  isBackwards,
  type DateRange,
} from '@/features/super-admin/communication/shared/date-range'
import { dateKey, formatDate, formatDateTime } from '@/features/super-admin/communication/shared/format'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import {
  TIMELINE_KIND_LABEL,
  buildTimeline,
  type TimelineEvent,
  type TimelineKind,
} from '@/features/super-admin/communication/timeline/timeline-model'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { tenantName } from '@/features/super-admin/platform-control/shared/lookups'
import type { CrmModule } from '@/lib/crm-module'

const PAGE_SIZE = 12

const KIND_ICON: Record<TimelineKind, LucideIcon> = {
  SMS: MessageSquareTextIcon,
  EMAIL: MailIcon,
  CALL: PhoneIcon,
  VOICEMAIL: VoicemailIcon,
  ASSIGNMENT: UserRoundCogIcon,
  STATUS_CHANGE: WorkflowIcon,
  NOTE: StickyNoteIcon,
  FOLLOW_UP: CalendarCheckIcon,
  CONSENT: ShieldCheckIcon,
}

type Filters = { contact: string; record: string; tenant: string; kind: string }

/**
 * One timeline of everything that happened with the contacts of one CRM: texts, emails, voicemails, calls,
 * assignments, status changes, notes, follow-ups and consent changes. Narrow it to a contact, a linked lead, loan,
 * listing or transaction, or a tenant. Each event links to the page that holds its record.
 */
export function TimelinePage({ crm }: { crm: CrmModule }) {
  const { data, contactName, contactOf } = useCommunication(crm)
  const paramContact = useSearchParams().get('contact')
  const [range, setRange] = useState<DateRange>(EMPTY_RANGE)

  const events = useMemo(() => buildTimeline(crm, data), [crm, data])
  const inDates = useMemo(() => events.filter((e) => inRange(e.at, range)), [events, range])
  const initialFilters = useMemo<Filters>(
    () => ({
      contact: paramContact && data.contacts.some((c) => c.id === paramContact) ? paramContact : ALL,
      record: ALL,
      tenant: ALL,
      kind: ALL,
    }),
    [paramContact, data.contacts],
  )
  const table = useTableState({
    rows: inDates,
    searchText: (e) =>
      `${e.title} ${e.detail} ${contactName(e.contactId)} ${e.byUserId ? staffName(e.byUserId) : ''}`,
    filterPredicates: {
      contact: (e: TimelineEvent, v: string) => e.contactId === v,
      record: (e: TimelineEvent, v: string) => contactOf(e.contactId)?.record?.id === v,
      tenant: (e: TimelineEvent, v: string) => contactOf(e.contactId)?.tenantId === v,
      kind: (e: TimelineEvent, v: string) => e.kind === v,
    },
    initialFilters,
    sortValues: {},
    pageSize: PAGE_SIZE,
  })

  const contactOptions = data.contacts.map((c) => ({ value: c.id, label: c.fullName }))
  const recordOptions = data.contacts.flatMap((c) =>
    c.record ? [{ value: c.record.id, label: c.record.label }] : [],
  )
  const tenantOptions = [...new Set(data.contacts.map((c) => c.tenantId))].map((id) => ({
    value: id,
    label: tenantName(id),
  }))
  const kindOptions = (Object.keys(TIMELINE_KIND_LABEL) as TimelineKind[]).map((value) => ({
    value,
    label: TIMELINE_KIND_LABEL[value],
  }))
  const filtered = table.isFiltered || range.from !== '' || range.to !== ''
  const reset = () => {
    table.reset()
    setRange(EMPTY_RANGE)
  }

  const summary = useMemo(() => {
    const rows = table.filteredRows
    return {
      total: rows.length,
      messages: rows.filter((e) => e.kind === 'SMS' || e.kind === 'EMAIL' || e.kind === 'VOICEMAIL').length,
      calls: rows.filter((e) => e.kind === 'CALL').length,
      changes: rows.filter((e) =>
        ['ASSIGNMENT', 'STATUS_CHANGE', 'NOTE', 'FOLLOW_UP', 'CONSENT'].includes(e.kind),
      ).length,
    }
  }, [table.filteredRows])

  const groups = useMemo(() => {
    const map = new Map<string, TimelineEvent[]>()
    for (const e of table.result.rows) {
      const key = dateKey(e.at)
      map.set(key, [...(map.get(key) ?? []), e])
    }
    return [...map.entries()]
  }, [table.result.rows])

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Conversation Timeline"
        description="Everything that happened with the contacts of this CRM in one list: messages, calls, assignments, status changes, notes, follow-ups and consent changes. Contacts of the other CRM never appear."
        crumbs={communicationCrumbs(crm, 'Conversation Timeline')}
        badge={<CrmBadge crm={crm} />}
      />

      <StatGrid>
        <StatCard label="Events" value={summary.total} hint="In the filters below" icon={HistoryIcon} />
        <StatCard
          label="Messages"
          value={summary.messages}
          hint="Texts, emails and voicemails"
          icon={MessageSquareTextIcon}
        />
        <StatCard label="Calls" value={summary.calls} hint="Inbound and outbound" icon={PhoneIcon} />
        <StatCard
          label="Changes"
          value={summary.changes}
          hint="Assignments, notes, consent and more"
          icon={WorkflowIcon}
        />
      </StatGrid>

      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search the timeline"
        searchPlaceholder="Search by contact, event or detail"
        canReset={filtered}
        onReset={reset}
      >
        <FilterSelect
          label="Contact"
          value={table.filters.contact}
          onValueChange={(v) => table.setFilter('contact', v)}
          allLabel="All contacts"
          options={contactOptions}
        />
        <FilterSelect
          label="Linked record"
          value={table.filters.record}
          onValueChange={(v) => table.setFilter('record', v)}
          allLabel="All leads, loans and listings"
          options={recordOptions}
        />
        <FilterSelect
          label="Tenant"
          value={table.filters.tenant}
          onValueChange={(v) => table.setFilter('tenant', v)}
          allLabel="All tenants"
          options={tenantOptions}
        />
        <FilterSelect
          label="Event type"
          value={table.filters.kind}
          onValueChange={(v) => table.setFilter('kind', v)}
          allLabel="All events"
          options={kindOptions}
        />
        <DateRangeFilter value={range} onChange={setRange} label="Event" />
      </FilterBar>
      {isBackwards(range) && (
        <p role="alert" className="text-destructive text-sm">
          The start date is after the end date, so nothing can match.
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Timeline</CardTitle>
          <CardDescription>Newest first. Future follow-ups are shown as due.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {groups.length === 0 ? (
            <EmptyResults
              icon={HistoryIcon}
              title="No events match"
              description="Nothing matches the search, filters and dates."
              onReset={filtered ? reset : undefined}
            />
          ) : (
            groups.map(([day, list]) => (
              <section key={day} className="flex flex-col gap-3" aria-label={formatDate(`${day}T12:00:00Z`)}>
                <h2 className="text-muted-foreground text-sm font-medium">
                  {formatDate(`${day}T12:00:00Z`)}
                </h2>
                <ol className="flex flex-col gap-3" aria-label={`Events on ${day}`}>
                  {list.map((e) => {
                    const Icon = KIND_ICON[e.kind]
                    return (
                      <li key={e.id} className="flex items-start gap-3" data-kind={e.kind}>
                        <span
                          aria-hidden
                          className="bg-muted text-muted-foreground mt-0.5 grid size-8 shrink-0 place-items-center rounded-full"
                        >
                          <Icon className="size-4" />
                        </span>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
                          <p className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{e.title}</span>
                            <span className="text-muted-foreground">· {contactName(e.contactId)}</span>
                            {e.simulated && <Badge variant="secondary">Simulated</Badge>}
                          </p>
                          <p className="text-muted-foreground break-words">{e.detail}</p>
                          <p className="text-muted-foreground flex flex-wrap gap-x-3 text-xs">
                            <span>{formatDateTime(e.at)}</span>
                            {e.byUserId && <span>{staffName(e.byUserId)}</span>}
                            {e.href && (
                              <Link className="text-primary underline-offset-4 hover:underline" href={e.href}>
                                Open record
                              </Link>
                            )}
                          </p>
                        </div>
                      </li>
                    )
                  })}
                </ol>
              </section>
            ))
          )}
          <TablePagination
            page={table.result.page}
            pageCount={table.result.pageCount}
            total={table.result.total}
            from={table.result.from}
            to={table.result.to}
            noun="events"
            onPageChange={table.setPage}
          />
        </CardContent>
      </Card>
    </div>
  )
}
