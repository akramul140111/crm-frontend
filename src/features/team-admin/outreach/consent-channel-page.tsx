'use client'

import {
  ArrowLeftIcon,
  CalendarX2Icon,
  CheckCircle2Icon,
  SendIcon,
  ShieldCheckIcon,
  ShieldQuestionIcon,
  UserXIcon,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar } from '@/components/admin/filter-bar'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { buildConsentRows, SOURCE_LABEL } from '@/features/super-admin/communication/consent/consent-model'
import { formatDate, formatNumber } from '@/features/super-admin/communication/shared/format'
import { CONSENT_STATE_LABEL, ConsentStateBadge } from '@/features/super-admin/communication/shared/labels'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { TeamAdminCommunicationScope } from '@/features/team-admin/communications/communication-scope'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { CHANNEL_ICON, STATE_TONE } from '@/features/team-admin/outreach/consent-channel-cards'
import {
  CHANNEL_PAGES,
  CONSENT_STATES,
  channelBreakdown,
  channelRows,
  type ChannelListRow,
} from '@/features/team-admin/outreach/consent-channel-model'
import { ConsentContactDialog } from '@/features/team-admin/outreach/consent-details-dialogs'
import { Kpi, StackedBar } from '@/features/team-admin/outreach/detail-ui'
import type { ConsentChannelSlug } from '@/features/team-admin/outreach/outreach-hrefs'
import { useTenantPeople } from '@/features/team-admin/people/use-tenant-people'
import type { CrmModule } from '@/lib/crm-module'
import { communicationNow } from '@/redux/communication/clock'
import type { ConsentState } from '@/redux/communication/rules'

const PAGE_SIZE = 8
const STATE_ICON: Record<ConsentState, LucideIcon> = {
  GRANTED: CheckCircle2Icon,
  REVOKED: UserXIcon,
  EXPIRED: CalendarX2Icon,
  PENDING: SendIcon,
  UNKNOWN: ShieldQuestionIcon,
}
const STATE_NOTE: Record<ConsentState, string> = {
  GRANTED: 'Can be reached',
  REVOKED: 'Opted out',
  EXPIRED: 'Grant has ended',
  PENDING: 'Being asked',
  UNKNOWN: 'Treated as no consent',
}

/**
 * One consent channel's own page, `/team-admin/<crm>/consent-dnc/<sms|email|voicemail>`: how many contacts granted
 * consent, how the rest stand, and the list of contacts with each one's details. It opens on the granted contacts.
 */
export function ConsentChannelPage({ slug }: { slug: ConsentChannelSlug }) {
  const people = useTenantPeople()
  if (!people) return <ComingSoonSkeleton />
  return (
    <TeamAdminCommunicationScope people={people}>
      <ChannelView crm={people.crm} slug={slug} />
    </TeamAdminCommunicationScope>
  )
}

function ChannelView({ crm, slug }: { crm: CrmModule; slug: ConsentChannelSlug }) {
  const info = CHANNEL_PAGES[slug]
  const { data } = useCommunication(crm)
  const [state, setState] = useState<ConsentState | 'ALL'>('GRANTED')
  const [picked, setPicked] = useState<string | null>(null)

  const all = useMemo(() => {
    const rows = buildConsentRows(data, communicationNow())
    return {
      rows,
      list: channelRows(rows, data.consentEvents, info),
      breakdown: channelBreakdown(rows, info.channel),
    }
  }, [data, info])
  const shown = useMemo(
    () => (state === 'ALL' ? all.list : all.list.filter((r) => r.state === state)),
    [all.list, state],
  )
  const table = useTableState({
    rows: shown,
    searchText: (r) =>
      `${r.row.contact.fullName} ${r.row.contact.email} ${r.row.contact.phone} ${r.row.contact.role}`,
    filterPredicates: {},
    initialFilters: {},
    sortValues: {
      name: (r: ChannelListRow) => r.row.contact.fullName,
      since: (r: ChannelListRow) => (r.latest ? Date.parse(r.latest.at) : 0),
    },
    initialSort: { columnId: 'name', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const Icon = CHANNEL_ICON[slug]
  const b = all.breakdown
  const none = <span className="text-muted-foreground">–</span>

  const columns: Column<ChannelListRow>[] = [
    {
      id: 'name',
      header: 'Contact',
      sortable: true,
      className: 'whitespace-normal',
      cell: (r) => (
        <div className="flex min-w-0 flex-col">
          <button
            type="button"
            className="text-primary text-left underline-offset-4 hover:underline"
            onClick={() => setPicked(r.row.contact.id)}
          >
            {r.row.contact.fullName}
          </button>
          <span className="text-muted-foreground text-xs">{r.row.contact.role}</span>
        </div>
      ),
    },
    {
      id: 'reach',
      header: info.via === 'email' ? 'Email' : 'Phone',
      hideBelow: 'sm',
      cell: (r) => (
        <span className="break-all">{info.via === 'email' ? r.row.contact.email : r.row.contact.phone}</span>
      ),
    },
    { id: 'state', header: 'Consent', cell: (r) => <ConsentStateBadge state={r.state} /> },
    {
      id: 'since',
      header: 'Last change',
      sortable: true,
      hideBelow: 'md',
      cell: (r) => (r.latest ? formatDate(r.latest.at) : none),
    },
    {
      id: 'until',
      header: 'Valid until',
      hideBelow: 'lg',
      cell: (r) => (r.latest?.validUntil ? formatDate(r.latest.validUntil) : none),
    },
    {
      id: 'source',
      header: 'Source',
      hideBelow: 'lg',
      cell: (r) => (r.latest ? SOURCE_LABEL[r.latest.source] : none),
    },
    {
      id: 'by',
      header: 'Recorded by',
      hideBelow: 'xl',
      cell: (r) =>
        r.latest ? (r.latest.byUserId ? staffName(r.latest.byUserId) : 'The contact or system') : none,
    },
    {
      id: 'blocked',
      header: 'Do not contact',
      hideBelow: 'md',
      cell: (r) => (r.blocked ? <StatusBadge tone="danger">{r.blocked}</StatusBadge> : none),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => (
        <RowActionsMenu
          label={r.row.contact.fullName}
          actions={[{ label: 'View details', onSelect: () => setPicked(r.row.contact.id) }]}
        />
      ),
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={crmPath(crm, '/team-admin/dashboard')} />}>
              Team Admin
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>Outreach &amp; Compliance</BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={crmPath(crm, '/team-admin/consent-dnc')} />}>
              Consent &amp; DNC
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{info.title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <Card className="overflow-hidden py-0" data-slot="consent-channel-hero">
        <div className="from-primary/10 via-primary/5 flex flex-col gap-5 border-b bg-gradient-to-r to-transparent p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="bg-primary text-primary-foreground grid size-14 shrink-0 place-items-center rounded-xl">
              <Icon aria-hidden className="size-7" />
            </span>
            <div className="flex min-w-0 flex-col gap-2">
              <h1 className="text-2xl leading-tight font-semibold break-words">{info.title}</h1>
              <div className="flex flex-wrap items-center gap-2">
                <CrmBadge crm={crm} />
                <Badge variant="secondary">
                  <ShieldCheckIcon aria-hidden data-icon="inline-start" />
                  {b.grantedPct === null ? 'No contacts' : `${b.grantedPct}% granted`}
                </Badge>
              </div>
              <p className="text-muted-foreground max-w-prose text-sm">{info.description}</p>
            </div>
          </div>
          <Link
            href={crmPath(crm, '/team-admin/consent-dnc')}
            className={buttonVariants({ variant: 'outline', size: 'sm', className: 'shrink-0' })}
          >
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Back to Consent &amp; DNC
          </Link>
        </div>
        <div
          role="group"
          aria-label={`${info.title} by state`}
          className="divide-border grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-5"
        >
          {CONSENT_STATES.map((s) => (
            <Kpi
              key={s}
              icon={STATE_ICON[s]}
              label={CONSENT_STATE_LABEL[s]}
              value={formatNumber(b.counts[s])}
              note={s === 'GRANTED' ? `of ${formatNumber(b.total)} contacts` : STATE_NOTE[s]}
            />
          ))}
        </div>
        <div className="border-t px-5 py-4">
          <StackedBar
            label={info.title}
            segments={CONSENT_STATES.map((s) => ({
              key: s,
              label: CONSENT_STATE_LABEL[s],
              count: b.counts[s],
              tone: STATE_TONE[s],
            }))}
          />
        </div>
      </Card>

      <div className="flex flex-col gap-4">
        <Tabs
          value={state}
          onValueChange={(v) => {
            setState(v as ConsentState | 'ALL')
            table.setPage(1)
          }}
        >
          <TabsList aria-label="Consent state" className="max-w-full">
            {CONSENT_STATES.map((s) => (
              <TabsTrigger key={s} value={s}>
                {CONSENT_STATE_LABEL[s]} ({b.counts[s]})
              </TabsTrigger>
            ))}
            <TabsTrigger value="ALL">All ({b.total})</TabsTrigger>
          </TabsList>
        </Tabs>
        <FilterBar
          search={table.search}
          onSearchChange={table.setSearch}
          searchLabel={`Search ${info.title} contacts`}
          searchPlaceholder="Search by name, email, phone or role"
          canReset={table.isFiltered}
          onReset={table.reset}
        />
        <DataTable
          rows={table.result.rows}
          columns={columns}
          getRowId={(r) => r.row.contact.id}
          sort={table.sort}
          onSort={table.toggleSort}
          caption={`${info.title} by contact`}
          empty={
            <EmptyResults
              icon={ShieldQuestionIcon}
              title="No contacts here"
              description={
                state === 'ALL' || table.isFiltered
                  ? 'Nothing matches the search.'
                  : `No contact is in the "${CONSENT_STATE_LABEL[state]}" state for this channel.`
              }
              onReset={table.isFiltered ? table.reset : undefined}
            />
          }
        />
        <TablePagination
          page={table.result.page}
          pageCount={table.result.pageCount}
          total={table.result.total}
          from={table.result.from}
          to={table.result.to}
          noun="contacts"
          onPageChange={table.setPage}
        />
      </div>

      <ConsentContactDialog
        crm={crm}
        contactId={picked}
        channel={info.channel}
        open={picked !== null}
        onOpenChange={(open) => !open && setPicked(null)}
      />
    </div>
  )
}
