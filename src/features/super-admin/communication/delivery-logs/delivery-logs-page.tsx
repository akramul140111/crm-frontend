'use client'

import {
  AlertOctagonIcon,
  CheckCircle2Icon,
  EyeIcon,
  MailOpenIcon,
  PackageCheckIcon,
  SendIcon,
  ShieldBanIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { BreakdownCard } from '@/features/super-admin/commercial/shared/commercial-charts'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import {
  DateRangeFilter,
  EMPTY_RANGE,
  inRange,
  isBackwards,
  type DateRange,
} from '@/features/super-admin/communication/shared/date-range'
import { formatDateTime, formatPercent } from '@/features/super-admin/communication/shared/format'
import {
  CHANNEL_LABEL,
  DELIVERY_STATUS_LABEL,
  DeliveryStatusBadge,
  deliveryStatusOptions,
} from '@/features/super-admin/communication/shared/labels'
import {
  useCommunicationCrumbs,
  useCommunicationScope,
} from '@/features/super-admin/communication/shared/scope'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import type { CrmModule } from '@/lib/crm-module'
import type { DeliveryLog } from '@/mocks/communication/types'

const PAGE_SIZE = 8

type ChannelTab = 'ALL' | 'SMS' | 'EMAIL'
type Filters = { status: string; source: string; origin: string }
const INITIAL_FILTERS: Filters = { status: ALL, source: ALL, origin: ALL }

const SOURCE_LABEL: Record<DeliveryLog['source'], string> = {
  CONVERSATION: 'Conversation',
  SEQUENCE: 'Sequence',
  CAMPAIGN: 'Campaign',
}

const filterPredicates = {
  status: (l: DeliveryLog, v: string) => l.status === v,
  source: (l: DeliveryLog, v: string) => l.source === v,
  origin: (l: DeliveryLog, v: string) => l.origin === v,
}

const OriginBadge = ({ origin }: { origin: DeliveryLog['origin'] }) => (
  <StatusBadge tone={origin === 'SIMULATED' ? 'info' : 'neutral'}>
    {origin === 'SIMULATED' ? 'Simulated in this tab' : 'Sample data'}
  </StatusBadge>
)

/**
 * Delivery logs of one CRM, for texts and emails together. Every event is a mock: the sample rows are generated
 * data and the simulated rows were made in this browser tab. No provider has confirmed any delivery, open or click.
 */
export function DeliveryLogsPage({
  crm,
  channel,
  title = 'Delivery Logs',
  description = 'What happened to each text and email of this CRM: delivered, failed, bounced or blocked before sending. SMS and email share one log, with a tab for each.',
  extra,
}: {
  crm: CrmModule
  /** Show one channel only, with no tabs. */
  channel?: 'SMS' | 'EMAIL'
  title?: string
  description?: string
  /** Extra content placed after the headline numbers. */
  extra?: React.ReactNode
}) {
  const { data, contactName } = useCommunication(crm)
  const scope = useCommunicationScope()
  const crumbs = useCommunicationCrumbs(crm, title)
  const [tab, setTab] = useState<ChannelTab>(channel ?? 'ALL')
  const [range, setRange] = useState<DateRange>(EMPTY_RANGE)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const scoped = useMemo(
    () => data.deliveryLogs.filter((l) => (tab === 'ALL' || l.channel === tab) && inRange(l.at, range)),
    [data.deliveryLogs, tab, range],
  )
  const table = useTableState({
    rows: scoped,
    searchText: (l) => `${contactName(l.contactId)} ${l.recipient} ${l.preview} ${l.failureReason ?? ''}`,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues: {
      at: (l: DeliveryLog) => Date.parse(l.at),
      contact: (l: DeliveryLog) => contactName(l.contactId),
      status: (l: DeliveryLog) => l.status,
      channel: (l: DeliveryLog) => l.channel,
    },
    initialSort: { columnId: 'at', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const summary = useMemo(() => {
    const emails = scoped.filter((l) => l.channel === 'EMAIL' && l.status === 'DELIVERED')
    return {
      total: scoped.length,
      delivered: scoped.filter((l) => l.status === 'DELIVERED').length,
      failed: scoped.filter((l) => l.status === 'FAILED' || l.status === 'BOUNCED').length,
      blocked: scoped.filter((l) => l.status === 'BLOCKED').length,
      openRate: emails.length === 0 ? null : (emails.filter((l) => l.opened).length / emails.length) * 100,
    }
  }, [scoped])
  const breakdown = (['DELIVERED', 'SENT', 'FAILED', 'BOUNCED', 'BLOCKED'] as const).map((s) => ({
    label: DELIVERY_STATUS_LABEL[s],
    value: scoped.filter((l) => l.status === s).length,
  }))
  const selected = data.deliveryLogs.find((l) => l.id === selectedId) ?? null
  const messageConversation = selected?.messageId
    ? data.messages.find((m) => m.id === selected.messageId)?.conversationId
    : undefined
  const filtered = table.isFiltered || range.from !== '' || range.to !== ''
  const reset = () => {
    table.reset()
    setRange(EMPTY_RANGE)
  }

  const columns: Column<DeliveryLog>[] = [
    { id: 'at', header: 'Time', sortable: true, cell: (l) => formatDateTime(l.at) },
    {
      id: 'contact',
      header: 'Recipient',
      sortable: true,
      className: 'whitespace-normal',
      cell: (l) => (
        <div className="flex min-w-0 flex-col">
          <button
            type="button"
            className="text-primary text-left underline-offset-4 hover:underline"
            onClick={() => setSelectedId(l.id)}
          >
            {contactName(l.contactId)}
          </button>
          <span className="text-muted-foreground text-xs break-all">{l.recipient}</span>
        </div>
      ),
    },
    {
      id: 'preview',
      header: 'Message',
      hideBelow: 'lg',
      className: 'max-w-64 whitespace-normal',
      cell: (l) => <span className="line-clamp-2">{l.preview}</span>,
    },
    {
      id: 'channel',
      header: 'Channel',
      sortable: true,
      hideBelow: 'sm',
      cell: (l) => CHANNEL_LABEL[l.channel],
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (l) => <DeliveryStatusBadge status={l.status} />,
    },
    { id: 'source', header: 'Source', hideBelow: 'xl', cell: (l) => SOURCE_LABEL[l.source] },
    { id: 'origin', header: 'Event', hideBelow: 'xl', cell: (l) => <OriginBadge origin={l.origin} /> },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (l) => (
        <RowActionsMenu
          label={`${contactName(l.contactId)} delivery`}
          actions={[{ label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(l.id) }]}
        />
      ),
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title={title}
        description={description}
        crumbs={crumbs}
        badge={<CrmBadge crm={crm} />}
        actions={
          <ExportButton
            rows={table.filteredRows}
            filename={`${crm}-delivery-logs.csv`}
            columns={[
              { header: 'Time', value: (l) => l.at },
              { header: 'Contact', value: (l) => contactName(l.contactId) },
              { header: 'Recipient', value: (l) => l.recipient },
              { header: 'Channel', value: (l) => l.channel },
              { header: 'Status', value: (l) => l.status },
              { header: 'Failure reason', value: (l) => l.failureReason },
              { header: 'Event', value: (l) => (l.origin === 'SIMULATED' ? 'Simulated' : 'Sample data') },
            ]}
          />
        }
      />

      <Alert>
        <PackageCheckIcon aria-hidden />
        <AlertTitle>Mock events, not provider reports</AlertTitle>
        <AlertDescription>
          No SMS or email provider is connected, so nothing here was confirmed by a carrier or mail server.
          Sample rows are generated data; rows marked simulated were made by replying in this browser tab.
        </AlertDescription>
      </Alert>

      <StatGrid className="xl:grid-cols-5">
        <StatCard label="Messages" value={summary.total} hint="In the filters above" icon={SendIcon} />
        <StatCard label="Delivered" value={summary.delivered} hint="Mock delivery" icon={CheckCircle2Icon} />
        <StatCard
          label="Failed or bounced"
          value={summary.failed}
          hint="Did not arrive"
          icon={AlertOctagonIcon}
        />
        <StatCard
          label="Blocked"
          value={summary.blocked}
          hint="Stopped by consent or suppression"
          icon={ShieldBanIcon}
        />
        <StatCard
          label="Email open rate"
          value={summary.openRate === null ? 'None' : formatPercent(summary.openRate)}
          hint="Opened, of delivered emails (mock)"
          icon={MailOpenIcon}
        />
      </StatGrid>

      {extra}

      <BreakdownCard
        title="Messages by status"
        description="Where the messages in the filters ended up."
        items={breakdown}
        isMoney={false}
        emptyText="No messages in this range."
      />

      <div className="flex flex-col gap-4">
        {!channel && (
          <Tabs
            value={tab}
            onValueChange={(v) => {
              setTab(v as ChannelTab)
              table.setPage(1)
            }}
          >
            <TabsList>
              <TabsTrigger value="ALL">All</TabsTrigger>
              <TabsTrigger value="SMS">SMS</TabsTrigger>
              <TabsTrigger value="EMAIL">Email</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        <FilterBar
          search={table.search}
          onSearchChange={table.setSearch}
          searchLabel="Search delivery logs"
          searchPlaceholder="Search by recipient, message or reason"
          canReset={filtered}
          onReset={reset}
        >
          <FilterSelect
            label="Status"
            value={table.filters.status}
            onValueChange={(v) => table.setFilter('status', v)}
            allLabel="All statuses"
            options={deliveryStatusOptions}
          />
          <FilterSelect
            label="Source"
            value={table.filters.source}
            onValueChange={(v) => table.setFilter('source', v)}
            allLabel="Any source"
            options={Object.entries(SOURCE_LABEL).map(([value, label]) => ({ value, label }))}
          />
          <FilterSelect
            label="Event type"
            value={table.filters.origin}
            onValueChange={(v) => table.setFilter('origin', v)}
            allLabel="Sample and simulated"
            options={[
              { value: 'SEED', label: 'Sample data' },
              { value: 'SIMULATED', label: 'Simulated in this tab' },
            ]}
          />
          <DateRangeFilter value={range} onChange={setRange} label="Sent" />
        </FilterBar>
        {isBackwards(range) && (
          <p role="alert" className="text-destructive text-sm">
            The start date is after the end date, so nothing can match.
          </p>
        )}
        <DataTable
          rows={table.result.rows}
          columns={columns}
          getRowId={(l) => l.id}
          sort={table.sort}
          onSort={table.toggleSort}
          caption={`Delivery logs of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`}
          empty={
            <EmptyResults
              icon={PackageCheckIcon}
              title="No delivery events match"
              description="Nothing matches the search, filters and dates."
              onReset={filtered ? reset : undefined}
            />
          }
        />
        <TablePagination
          page={table.result.page}
          pageCount={table.result.pageCount}
          total={table.result.total}
          from={table.result.from}
          to={table.result.to}
          noun="delivery events"
          onPageChange={table.setPage}
        />
      </div>

      <DetailsSheet
        open={selected !== null}
        onOpenChange={(open) => !open && setSelectedId(null)}
        title={
          selected && (
            <>
              <span>{contactName(selected.contactId)}</span>
              <DeliveryStatusBadge status={selected.status} />
            </>
          )
        }
        description={selected ? `${CHANNEL_LABEL[selected.channel]} · ${formatDateTime(selected.at)}` : ''}
      >
        {selected && (
          <>
            <OriginBadge origin={selected.origin} />
            <DetailList
              items={[
                { label: 'Event ID', value: <span className="font-mono text-xs">{selected.id}</span> },
                { label: 'Recipient', value: <span className="break-all">{selected.recipient}</span> },
                { label: 'Source', value: SOURCE_LABEL[selected.source] },
                { label: 'Provider', value: selected.provider ?? 'Not specified in the sample data' },
                { label: 'Confirmed by provider', value: 'No: this is a mock event' },
                { label: selected.channel === 'EMAIL' ? 'Subject' : 'Message', value: selected.preview },
              ]}
            />
            {selected.failureReason && (
              <Alert variant="destructive">
                <AlertTitle>
                  {selected.status === 'BLOCKED' ? 'Why it was blocked' : 'Why it failed'}
                </AlertTitle>
                <AlertDescription>{selected.failureReason}</AlertDescription>
              </Alert>
            )}
            {selected.channel === 'EMAIL' && (
              <DetailsSection title="Email engagement (mock)">
                <DetailList
                  items={[
                    { label: 'Opened', value: selected.opened ? 'Yes' : 'No' },
                    { label: 'Clicked a link', value: selected.clicked ? 'Yes' : 'No' },
                    {
                      label: 'Bounce',
                      value: selected.bounceType
                        ? selected.bounceType === 'HARD'
                          ? 'Hard bounce'
                          : 'Soft bounce'
                        : 'None',
                    },
                  ]}
                />
              </DetailsSection>
            )}
            {messageConversation && (
              <Link
                className="text-primary text-sm underline-offset-4 hover:underline"
                href={`${scope.inboxHref(crm, selected.channel)}?conversation=${messageConversation}`}
              >
                Open the conversation
              </Link>
            )}
          </>
        )}
      </DetailsSheet>
    </div>
  )
}
