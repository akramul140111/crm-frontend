'use client'

import {
  ArchiveIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  CopyIcon,
  DropletsIcon,
  EyeIcon,
  MailOpenIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  SendIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { ColumnsCard } from '@/features/super-admin/commercial/shared/commercial-charts'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { CampaignFormDialog } from '@/features/super-admin/communication/campaigns/campaign-form-dialog'
import { useCampaignActions } from '@/features/super-admin/communication/campaigns/use-campaign-actions'
import { CAMPAIGN_TYPES, rates } from '@/features/super-admin/communication/campaigns/campaign-form'
import {
  useCommunicationCrumbs,
  useCommunicationScope,
} from '@/features/super-admin/communication/shared/scope'
import { formatDate, formatNumber } from '@/features/super-admin/communication/shared/format'
import {
  CampaignStatusBadge,
  campaignStatusOptions,
} from '@/features/super-admin/communication/shared/labels'
import { describeDelay } from '@/features/super-admin/communication/shared/steps'
import { staffName } from '@/features/super-admin/communication/shared/staff'
import { useCommunication } from '@/features/super-admin/communication/shared/use-communication'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import type { CrmModule } from '@/lib/crm-module'
import type { Campaign } from '@/mocks/communication/types'

const PAGE_SIZE = 6

type Filters = { status: string; channel: string; type: string }
const INITIAL_FILTERS: Filters = { status: ALL, channel: ALL, type: ALL }

const filterPredicates = {
  status: (c: Campaign, v: string) => c.status === v,
  channel: (c: Campaign, v: string) => c.channel === v,
  type: (c: Campaign, v: string) => c.campaignType === v,
}

const sortValues = {
  name: (c: Campaign) => c.name,
  status: (c: Campaign) => c.status,
  audience: (c: Campaign) => c.audienceSize,
  sent: (c: Campaign) => c.metrics.sent,
  open: (c: Campaign) => rates(c.metrics).open,
  start: (c: Campaign) => (c.startAt ? Date.parse(c.startAt) : 0),
}

const FUNNEL = [
  ['recipients', 'Recipients'],
  ['sent', 'Sent'],
  ['delivered', 'Delivered'],
  ['opened', 'Opened'],
  ['clicked', 'Clicked'],
  ['replied', 'Replied'],
  ['bounced', 'Bounced'],
  ['unsubscribed', 'Unsubscribed'],
  ['suppressed', 'Left out (suppressed or no consent)'],
] as const

/**
 * Drip and nurture campaigns of one CRM. The numbers are sample data and nothing here sends anything. A campaign
 * leaves out contacts without consent for its channel, and suppressed addresses.
 */
export function CampaignsPage({
  crm,
  detail,
}: {
  crm: CrmModule
  /**
   * Where a campaign's details are shown. Without it (the Super Admin) they open in a side sheet. With it (the Team Admin)
   * the campaign's name and **View details** go to the campaign's own page, and no sheet is used.
   */
  detail?: { href: (campaignId: string) => string; open: (campaignId: string) => void }
}) {
  const { data } = useCommunication(crm)
  const { change, duplicate } = useCampaignActions(crm)
  const { can } = useCommunicationScope()
  const crumbs = useCommunicationCrumbs(crm, 'Campaigns')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Campaign | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const table = useTableState({
    rows: data.campaigns,
    searchText: (c) => `${c.name} ${c.audience} ${CAMPAIGN_TYPES[c.campaignType]}`,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'start', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const summary = useMemo(() => {
    const sent = data.campaigns.reduce((n, c) => n + c.metrics.sent, 0)
    const emails = data.campaigns.filter((c) => c.channel === 'EMAIL')
    const delivered = emails.reduce((n, c) => n + c.metrics.delivered, 0)
    const opened = emails.reduce((n, c) => n + c.metrics.opened, 0)
    return {
      active: data.campaigns.filter((c) => c.status === 'ACTIVE').length,
      scheduled: data.campaigns.filter((c) => c.status === 'SCHEDULED').length,
      sent,
      openRate: delivered === 0 ? 0 : Math.round((opened / delivered) * 100),
    }
  }, [data.campaigns])
  const chart = useMemo(
    () =>
      data.campaigns
        .filter((c) => c.channel === 'EMAIL' && c.metrics.delivered > 0)
        .map((c) => ({
          label: c.name.length > 22 ? `${c.name.slice(0, 20)}...` : c.name,
          open: rates(c.metrics).open,
          click: rates(c.metrics).click,
        })),
    [data.campaigns],
  )
  const selected = data.campaigns.find((c) => c.id === selectedId) ?? null
  const templateName = (id: string | null) => data.templates.find((t) => t.id === id)?.name ?? 'No template'

  const openForm = (c: Campaign | null) => {
    setSelectedId(null)
    setEditing(c)
    setFormOpen(true)
  }
  const menuFor = (c: Campaign): RowAction[] => {
    const actions: RowAction[] = [
      {
        label: 'View details',
        icon: EyeIcon,
        onSelect: () => (detail ? detail.open(c.id) : setSelectedId(c.id)),
      },
      { label: 'Edit', icon: PencilIcon, onSelect: () => openForm(c) },
      {
        label: 'Duplicate',
        icon: CopyIcon,
        onSelect: () => duplicate(c),
      },
    ]
    if (c.status === 'DRAFT' || c.status === 'SCHEDULED' || c.status === 'PAUSED')
      actions.push({
        label: c.status === 'PAUSED' ? 'Resume' : 'Activate',
        icon: PlayIcon,
        separated: true,
        onSelect: () => change(c, 'ACTIVE'),
      })
    if (c.status === 'ACTIVE') {
      actions.push({ label: 'Pause', icon: PauseIcon, separated: true, onSelect: () => change(c, 'PAUSED') })
      actions.push({
        label: 'Mark completed',
        icon: CheckCircle2Icon,
        onSelect: () => change(c, 'COMPLETED'),
      })
    }
    if (c.status === 'ARCHIVED')
      actions.push({
        label: 'Restore as draft',
        icon: CheckCircle2Icon,
        separated: true,
        onSelect: () => change(c, 'DRAFT'),
      })
    else actions.push({ label: 'Archive', icon: ArchiveIcon, onSelect: () => change(c, 'ARCHIVED') })
    // A reader can only view a campaign; each change needs its own permission.
    return actions.filter(
      (a) =>
        a.label === 'View details' ||
        can(a.label === 'Duplicate' ? 'marketing_campaign:create' : 'marketing_campaign:update'),
    )
  }

  const columns: Column<Campaign>[] = [
    {
      id: 'name',
      header: 'Campaign',
      sortable: true,
      className: 'whitespace-normal',
      cell: (c) => (
        <div className="flex min-w-0 flex-col">
          {detail ? (
            <Link
              href={detail.href(c.id)}
              className="text-primary text-left underline-offset-4 hover:underline"
            >
              {c.name}
            </Link>
          ) : (
            <button
              type="button"
              className="text-primary text-left underline-offset-4 hover:underline"
              onClick={() => setSelectedId(c.id)}
            >
              {c.name}
            </button>
          )}
          <span className="text-muted-foreground text-xs">
            {CAMPAIGN_TYPES[c.campaignType]} · {c.channel === 'SMS' ? 'Text' : 'Email'}
          </span>
        </div>
      ),
    },
    {
      id: 'audience',
      header: 'Audience',
      sortable: true,
      hideBelow: 'md',
      className: 'whitespace-normal',
      cell: (c) => `${c.audience} (${formatNumber(c.audienceSize)})`,
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (c) => <CampaignStatusBadge status={c.status} />,
    },
    {
      id: 'sent',
      header: 'Sent',
      sortable: true,
      hideBelow: 'sm',
      className: 'tabular-nums',
      cell: (c) => formatNumber(c.metrics.sent),
    },
    {
      id: 'open',
      header: 'Open rate',
      sortable: true,
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (c) => (c.channel === 'EMAIL' && c.metrics.delivered ? `${rates(c.metrics).open}%` : '–'),
    },
    {
      id: 'click',
      header: 'Click rate',
      hideBelow: 'xl',
      className: 'tabular-nums',
      cell: (c) => (c.channel === 'EMAIL' && c.metrics.delivered ? `${rates(c.metrics).click}%` : '–'),
    },
    {
      id: 'start',
      header: 'Starts',
      sortable: true,
      hideBelow: 'lg',
      cell: (c) => (c.startAt ? formatDate(c.startAt) : 'Not set'),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (c) => <RowActionsMenu label={c.name} actions={menuFor(c)} />,
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Drip & Nurture Campaigns"
        description="Timed email and text campaigns to an audience of this CRM, with results. The numbers are sample data: nothing is sent from here."
        crumbs={crumbs}
        badge={<CrmBadge crm={crm} />}
        actions={
          can('marketing_campaign:create') && (
            <Button onClick={() => openForm(null)}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              New campaign
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard label="Active campaigns" value={summary.active} hint="Switched on" icon={PlayIcon} />
        <StatCard
          label="Scheduled"
          value={summary.scheduled}
          hint="Waiting for a start date"
          icon={CalendarClockIcon}
        />
        <StatCard
          label="Messages sent"
          value={formatNumber(summary.sent)}
          hint="Sample data, all campaigns"
          icon={SendIcon}
        />
        <StatCard
          label="Open rate"
          value={`${summary.openRate}%`}
          hint="Opened, of delivered emails"
          icon={MailOpenIcon}
        />
      </StatGrid>

      <ColumnsCard
        title="Engagement by campaign"
        description="Open and click rates, as a share of delivered messages. Campaigns that have not sent anything are left out."
        data={chart}
        series={[
          { key: 'open', label: 'Open rate (%)', color: 'var(--chart-1)' },
          { key: 'click', label: 'Click rate (%)', color: 'var(--chart-3)' },
        ]}
        isMoney={false}
        emptyText="No campaign has results yet."
      />

      <div className="flex flex-col gap-4">
        <FilterBar
          search={table.search}
          onSearchChange={table.setSearch}
          searchLabel="Search campaigns"
          searchPlaceholder="Search by name, audience or type"
          canReset={table.isFiltered}
          onReset={table.reset}
        >
          <FilterSelect
            label="Status"
            value={table.filters.status}
            onValueChange={(v) => table.setFilter('status', v)}
            allLabel="All statuses"
            options={campaignStatusOptions}
          />
          <FilterSelect
            label="Channel"
            value={table.filters.channel}
            onValueChange={(v) => table.setFilter('channel', v)}
            allLabel="Email and text"
            options={[
              { value: 'EMAIL', label: 'Email' },
              { value: 'SMS', label: 'Text' },
            ]}
          />
          <FilterSelect
            label="Type"
            value={table.filters.type}
            onValueChange={(v) => table.setFilter('type', v)}
            allLabel="All types"
            options={Object.entries(CAMPAIGN_TYPES).map(([value, label]) => ({ value, label }))}
          />
        </FilterBar>
        <DataTable
          rows={table.result.rows}
          columns={columns}
          getRowId={(c) => c.id}
          sort={table.sort}
          onSort={table.toggleSort}
          caption={`Campaigns of the ${crm === 'mortgage' ? 'Mortgage' : 'Realtor'} CRM`}
          empty={
            <EmptyResults
              icon={DropletsIcon}
              title="No campaigns match"
              description="Nothing matches the search and filters. Try fewer filters, or create a campaign."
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
          noun="campaigns"
          onPageChange={table.setPage}
        />
      </div>

      <CampaignFormDialog crm={crm} campaign={editing} open={formOpen} onOpenChange={setFormOpen} />

      <DetailsSheet
        open={selected !== null}
        onOpenChange={(open) => !open && setSelectedId(null)}
        title={
          selected && (
            <>
              <span>{selected.name}</span>
              <CampaignStatusBadge status={selected.status} />
            </>
          )
        }
        description={
          selected
            ? `${CAMPAIGN_TYPES[selected.campaignType]} campaign · ${selected.channel === 'SMS' ? 'text' : 'email'}`
            : ''
        }
        footer={
          selected &&
          can('marketing_campaign:update') && (
            <Button variant="outline" onClick={() => openForm(selected)}>
              <PencilIcon data-icon="inline-start" aria-hidden />
              Edit campaign
            </Button>
          )
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                { label: 'Campaign ID', value: <span className="font-mono text-xs">{selected.id}</span> },
                {
                  label: 'Audience',
                  value: `${selected.audience} (${formatNumber(selected.audienceSize)} people)`,
                },
                { label: 'Starts', value: selected.startAt ? formatDate(selected.startAt) : 'Not set' },
                { label: 'Ends', value: selected.endAt ? formatDate(selected.endAt) : 'No end date' },
                {
                  label: 'Created by',
                  value: `${staffName(selected.createdByUserId)} · ${formatDate(selected.createdAt)}`,
                },
              ]}
            />
            <DetailsSection title="Results (sample data)">
              <DetailList
                items={FUNNEL.map(([key, label]) => ({ label, value: formatNumber(selected.metrics[key]) }))}
              />
            </DetailsSection>
            <DetailsSection title={`Steps (${selected.steps.length})`}>
              <ol className="flex flex-col gap-2" aria-label="Campaign steps">
                {selected.steps.map((step) => (
                  <li key={step.id} className="rounded-lg border p-3 text-sm">
                    <p className="font-medium">
                      {step.order}. {describeDelay(step.delayHours)}
                    </p>
                    <p className="text-muted-foreground">{templateName(step.templateId)}</p>
                    {step.condition && <p className="text-muted-foreground">Only if: {step.condition}</p>}
                  </li>
                ))}
              </ol>
            </DetailsSection>
            <Alert>
              <AlertDescription>
                These results are sample data. When a campaign runs, contacts without consent for its channel
                and suppressed addresses are left out.
              </AlertDescription>
            </Alert>
          </>
        )}
      </DetailsSheet>
    </div>
  )
}
