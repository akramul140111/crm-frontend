'use client'

import {
  BadgeDollarSignIcon,
  EyeIcon,
  FileSignatureIcon,
  HandshakeIcon,
  HouseIcon,
  KeyRoundIcon,
  TagIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDate, humanize } from '@/features/super-admin/platform-control/shared/format'
import { formatMoney } from '@/features/team-admin/dashboard/dashboard-data'
import { leadsCrumbs } from '@/features/team-admin/leads-crm/leads/leads-page'
import {
  LISTING_STATUS_LABEL,
  listingRows,
  listingStatusLabel,
  offerRows,
  phaseLabel,
  summarizeListings,
  transactionRows,
  type ListingRow,
  type OfferRow,
  type TransactionRow,
} from '@/features/team-admin/leads-crm/listings/listings-data'
import {
  DEAL_TONE,
  LISTING_TONE,
  OFFER_TONE,
  recordHref,
} from '@/features/team-admin/leads-crm/listings/record-ui'
import { useRecordsData } from '@/features/team-admin/leads-crm/records/use-records'
import { LeadLink, OfferLeads } from '@/features/team-admin/leads-crm/records/records-ui'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import { usd } from '@/features/team-admin/people/users/format'

const PAGE_SIZE = 8

const TAB_VALUES = ['listings', 'offers', 'transactions'] as const

/** Listings, offers and transactions of the account, read only. */
export function ListingsTransactionsPage() {
  const scope = useTenantLeads()
  if (!scope) return <ComingSoonSkeleton />
  return <ListingsView scope={scope} />
}

function ListingsView({ scope }: { scope: TenantLeads }) {
  const { people } = scope
  const records = useRecordsData()
  const listings = useMemo(() => listingRows(people.tenantId, records), [people.tenantId, records])
  const offerList = useMemo(() => offerRows(people.tenantId, records), [people.tenantId, records])
  const deals = useMemo(
    () => transactionRows(people.tenantId, undefined, records),
    [people.tenantId, records],
  )
  const summary = useMemo(() => summarizeListings(listings, offerList, deals), [listings, offerList, deals])
  const router = useRouter()
  const asked = useSearchParams().get('tab')
  const tab = TAB_VALUES.includes(asked as (typeof TAB_VALUES)[number]) ? (asked as string) : 'listings'
  const agent = (id: string | null) => {
    const user = people.users.find((u) => u.id === id)
    return user ? fullName(user) : '—'
  }

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Listings & Transactions"
        description={`The listings, offers and deals of ${people.tenantName}. You can follow them here; your agents work them.`}
        crumbs={leadsCrumbs(scope, 'Listings & Transactions')}
        badge={<Badge variant="secondary">Realtor CRM</Badge>}
      />

      <StatGrid>
        <StatCard
          label="Active listings"
          value={summary.activeListings}
          hint={`${formatMoney(summary.listedValue)} listed`}
          icon={HouseIcon}
        />
        <StatCard
          label="Offers awaiting reply"
          value={summary.offersWaiting}
          hint="Submitted, not answered"
          icon={FileSignatureIcon}
          valueClassName={summary.offersWaiting > 0 ? 'text-warning' : undefined}
        />
        <StatCard
          label="Under contract"
          value={summary.underContract}
          hint="Deals on the way to closing"
          icon={HandshakeIcon}
        />
        <StatCard
          label="Closed this year"
          value={summary.closedThisYear}
          hint={`${formatMoney(summary.salesThisYear)} in sales`}
          icon={BadgeDollarSignIcon}
        />
      </StatGrid>

      {/* The key makes the tabs follow the address: a link to ?tab=transactions opens Deals even when this page was open before. */}
      <Tabs key={tab} defaultValue={tab} className="gap-6">
        <TabsList aria-label="Listings and transactions">
          <TabsTrigger value="listings">
            <HouseIcon aria-hidden />
            Listings
          </TabsTrigger>
          <TabsTrigger value="offers">
            <TagIcon aria-hidden />
            Offers
          </TabsTrigger>
          <TabsTrigger value="transactions">
            <KeyRoundIcon aria-hidden />
            Transactions
          </TabsTrigger>
        </TabsList>
        <TabsContent value="listings">
          <ListingsTable
            rows={listings}
            scope={scope}
            agent={agent}
            hrefOf={(r) => recordHref(people.crm, 'listings', r.id)}
            onOpen={(r) => router.push(recordHref(people.crm, 'listings', r.id))}
          />
        </TabsContent>
        <TabsContent value="offers">
          <OffersTable
            rows={offerList}
            scope={scope}
            agent={agent}
            hrefOf={(r) => recordHref(people.crm, 'offers', r.id)}
            onOpen={(r) => router.push(recordHref(people.crm, 'offers', r.id))}
          />
        </TabsContent>
        <TabsContent value="transactions">
          <DealsTable
            rows={deals}
            scope={scope}
            agent={agent}
            hrefOf={(r) => recordHref(people.crm, 'transactions', r.id)}
            onOpen={(r) => router.push(recordHref(people.crm, 'transactions', r.id))}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}

interface TableProps<T> {
  rows: readonly T[]
  /** The leads of the organization, to name and link the lead of each record. */
  scope: TenantLeads
  agent: (id: string | null) => string
  /** The page of a record, for the links. */
  hrefOf: (row: T) => string
  /** Goes to the page of a record, for the menu. */
  onOpen: (row: T) => void
}

function ListingsTable({ rows, scope, agent, hrefOf, onOpen }: TableProps<ListingRow>) {
  const table = useTableState({
    rows,
    searchText: (r) => `${r.address} ${agent(r.agentUserId)} ${listingStatusLabel(r.status)}`,
    filterPredicates: { status: (r: ListingRow, v: string) => r.status === v },
    initialFilters: { status: ALL },
    sortValues: {
      address: (r: ListingRow) => r.address,
      price: (r: ListingRow) => r.price,
      days: (r: ListingRow) => r.daysOnMarket,
      offers: (r: ListingRow) => r.offers,
    },
    initialSort: { columnId: 'price', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const columns: Column<ListingRow>[] = [
    {
      id: 'address',
      header: 'Property',
      sortable: true,
      cell: (r) => (
        <Link href={hrefOf(r)} className="flex flex-col text-left">
          <span className="text-primary font-medium underline-offset-4 hover:underline">{r.address}</span>
          <span className="text-muted-foreground text-xs">
            {r.side === 'OUR_LISTING' ? 'Our listing' : 'MLS listing'}
          </span>
        </Link>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (r) => (
        <StatusBadge tone={LISTING_TONE[r.status] ?? 'neutral'}>{listingStatusLabel(r.status)}</StatusBadge>
      ),
    },
    {
      id: 'phase',
      header: 'Phase',
      hideBelow: 'xl',
      cell: (r) => phaseLabel(r.phaseId) ?? <span className="text-muted-foreground">Out of the line</span>,
    },
    {
      id: 'price',
      header: 'List price',
      sortable: true,
      className: 'tabular-nums',
      cell: (r) => usd(r.price),
    },
    {
      id: 'lead',
      header: 'Lead',
      hideBelow: 'md',
      cell: (r) => <LeadLink leadId={r.leadId} scope={scope} prefix="Seller" />,
    },
    { id: 'agent', header: 'Listing agent', hideBelow: 'md', cell: (r) => agent(r.agentUserId) },
    {
      id: 'days',
      header: 'On market',
      sortable: true,
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (r) => `${r.daysOnMarket} days`,
    },
    {
      id: 'offers',
      header: 'Offers',
      sortable: true,
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (r) => r.offers,
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => (
        <RowActionsMenu
          label={r.address}
          actions={[{ label: 'View listing', icon: EyeIcon, onSelect: () => onOpen(r) }]}
        />
      ),
    },
  ]
  return (
    <TableCard
      title="Listings"
      description="Every listing of the account with how it is performing."
      noun="listings"
      table={table}
      columns={columns}
      total={rows.length}
      icon={HouseIcon}
      caption="Listings"
      filename="listings.csv"
      exportColumns={[
        { header: 'Property', value: (r: ListingRow) => r.address },
        { header: 'Lead', value: (r: ListingRow) => (r.leadId ? scope.nameOfLead(r.leadId) : 'No Lead') },
        { header: 'Status', value: (r: ListingRow) => listingStatusLabel(r.status) },
        { header: 'List price', value: (r: ListingRow) => r.price },
        { header: 'Days on market', value: (r: ListingRow) => r.daysOnMarket },
      ]}
      filters={
        <FilterSelect
          label="Listing status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={Object.entries(LISTING_STATUS_LABEL).map(([value, label]) => ({ value, label }))}
        />
      }
      getRowId={(r) => r.id}
    />
  )
}

function OffersTable({ rows, scope, agent, hrefOf, onOpen }: TableProps<OfferRow>) {
  const table = useTableState({
    rows,
    searchText: (r) => `${r.address} ${r.buyer} ${humanize(r.status)}`,
    filterPredicates: { status: (r: OfferRow, v: string) => r.status === v },
    initialFilters: { status: ALL },
    sortValues: { address: (r: OfferRow) => r.address, amount: (r: OfferRow) => r.amount },
    initialSort: { columnId: 'amount', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const columns: Column<OfferRow>[] = [
    {
      id: 'address',
      header: 'Property',
      sortable: true,
      cell: (r) => (
        <Link
          href={hrefOf(r)}
          className="text-primary text-left font-medium underline-offset-4 hover:underline"
        >
          {r.address}
        </Link>
      ),
    },
    { id: 'buyer', header: 'Buyer', hideBelow: 'sm', cell: (r) => r.buyer },
    {
      id: 'lead',
      header: 'Lead',
      hideBelow: 'md',
      cell: (r) => <OfferLeads buyerLeadId={r.buyerLeadId} sellerLeadId={r.sellerLeadId} scope={scope} />,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (r) => <StatusBadge tone={OFFER_TONE[r.status] ?? 'neutral'}>{humanize(r.status)}</StatusBadge>,
    },
    {
      id: 'phase',
      header: 'Phase',
      hideBelow: 'xl',
      cell: (r) => phaseLabel(r.phaseId) ?? <span className="text-muted-foreground">Out of the line</span>,
    },
    { id: 'amount', header: 'Offer', sortable: true, className: 'tabular-nums', cell: (r) => usd(r.amount) },
    { id: 'agent', header: 'Agent', hideBelow: 'md', cell: (r) => agent(r.agentUserId) },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => (
        <RowActionsMenu
          label={`offer on ${r.address}`}
          actions={[{ label: 'View offer', icon: EyeIcon, onSelect: () => onOpen(r) }]}
        />
      ),
    },
  ]
  return (
    <TableCard
      title="Offers"
      description="Offers and counters on the account's listings and for its buyers."
      noun="offers"
      table={table}
      columns={columns}
      total={rows.length}
      icon={TagIcon}
      caption="Offers"
      filename="offers.csv"
      exportColumns={[
        { header: 'Property', value: (r: OfferRow) => r.address },
        { header: 'Buyer', value: (r: OfferRow) => r.buyer },
        {
          header: 'Lead',
          value: (r: OfferRow) =>
            [
              r.buyerLeadId && `Buyer: ${scope.nameOfLead(r.buyerLeadId)}`,
              r.sellerLeadId && `Seller: ${scope.nameOfLead(r.sellerLeadId)}`,
            ]
              .filter(Boolean)
              .join('; ') || 'No Lead',
        },
        { header: 'Status', value: (r: OfferRow) => humanize(r.status) },
        { header: 'Offer', value: (r: OfferRow) => r.amount },
      ]}
      filters={
        <FilterSelect
          label="Offer status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={['DRAFT', 'SUBMITTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'].map((s) => ({
            value: s,
            label: humanize(s),
          }))}
        />
      }
      getRowId={(r) => r.id}
    />
  )
}

function DealsTable({ rows, scope, agent, hrefOf, onOpen }: TableProps<TransactionRow>) {
  const table = useTableState({
    rows,
    searchText: (r) => `${r.address} ${r.client} ${humanize(r.status)}`,
    filterPredicates: { status: (r: TransactionRow, v: string) => r.status === v },
    initialFilters: { status: ALL },
    sortValues: {
      address: (r: TransactionRow) => r.address,
      price: (r: TransactionRow) => r.price,
      closing: (r: TransactionRow) => (r.closingDate ? Date.parse(r.closingDate) : 0),
    },
    initialSort: { columnId: 'closing', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const columns: Column<TransactionRow>[] = [
    {
      id: 'address',
      header: 'Property',
      sortable: true,
      cell: (r) => (
        <Link href={hrefOf(r)} className="flex flex-col text-left">
          <span className="text-primary font-medium underline-offset-4 hover:underline">{r.address}</span>
          <span className="text-muted-foreground text-xs">
            {humanize(r.side)} side · {r.client}
          </span>
        </Link>
      ),
    },
    {
      id: 'lead',
      header: 'Lead',
      hideBelow: 'md',
      cell: (r) => <LeadLink leadId={r.leadId} scope={scope} />,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (r) => <StatusBadge tone={DEAL_TONE[r.status] ?? 'neutral'}>{humanize(r.status)}</StatusBadge>,
    },
    {
      id: 'phase',
      header: 'Phase',
      hideBelow: 'xl',
      cell: (r) => phaseLabel(r.phaseId) ?? <span className="text-muted-foreground">Out of the line</span>,
    },
    {
      id: 'price',
      header: 'Sale price',
      sortable: true,
      className: 'tabular-nums',
      cell: (r) => usd(r.price),
    },
    { id: 'agent', header: 'Agent', hideBelow: 'md', cell: (r) => agent(r.agentUserId) },
    {
      id: 'closing',
      header: 'Closing',
      sortable: true,
      hideBelow: 'lg',
      className: 'text-muted-foreground',
      cell: (r) => (r.closingDate ? formatDate(r.closingDate) : 'Not set'),
    },
    {
      id: 'progress',
      header: 'Milestones',
      hideBelow: 'xl',
      className: 'tabular-nums',
      cell: (r) => (r.milestonesTotal === 0 ? '—' : `${r.milestonesDone} of ${r.milestonesTotal}`),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => (
        <RowActionsMenu
          label={r.address}
          actions={[{ label: 'View deal', icon: EyeIcon, onSelect: () => onOpen(r) }]}
        />
      ),
    },
  ]
  return (
    <TableCard
      title="Transactions"
      description="Deals from contract to closing, with how far their milestones have come."
      noun="deals"
      table={table}
      columns={columns}
      total={rows.length}
      icon={KeyRoundIcon}
      caption="Transactions"
      filename="transactions.csv"
      exportColumns={[
        { header: 'Property', value: (r: TransactionRow) => r.address },
        { header: 'Lead', value: (r: TransactionRow) => (r.leadId ? scope.nameOfLead(r.leadId) : 'No Lead') },
        { header: 'Status', value: (r: TransactionRow) => humanize(r.status) },
        { header: 'Sale price', value: (r: TransactionRow) => r.price },
        { header: 'Closing', value: (r: TransactionRow) => r.closingDate },
      ]}
      filters={
        <FilterSelect
          label="Deal status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={['UNDER_CONTRACT', 'CLOSED', 'CANCELLED'].map((s) => ({ value: s, label: humanize(s) }))}
        />
      }
      getRowId={(r) => r.id}
    />
  )
}

/** A card with a searchable, filterable, paged table and a CSV export: shared by the three tabs. */
function TableCard<T>({
  title,
  description,
  noun,
  table,
  columns,
  total,
  icon,
  caption,
  filename,
  exportColumns,
  filters,
  getRowId,
}: {
  title: string
  description: string
  noun: string
  table: ReturnType<typeof useTableState<T, { status: string }>>
  columns: Column<T>[]
  total: number
  icon: typeof HouseIcon
  caption: string
  filename: string
  exportColumns: ReadonlyArray<{ header: string; value: (row: T) => string | number | null | undefined }>
  filters: React.ReactNode
  getRowId: (row: T) => string
}) {
  const { result } = table
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel={`Search ${noun}`}
            searchPlaceholder={`Search ${noun}`}
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            {filters}
          </FilterBar>
          <ExportButton rows={table.filteredRows} filename={filename} columns={exportColumns} />
        </div>
        <DataTable
          rows={result.rows}
          columns={columns}
          getRowId={getRowId}
          sort={table.sort}
          onSort={table.toggleSort}
          caption={caption}
          empty={
            <EmptyResults
              icon={icon}
              title={total === 0 ? `No ${noun} yet` : `No ${noun} match`}
              description={
                total === 0 ? `${title} will appear here.` : 'Nothing matches the search and filters.'
              }
              onReset={table.isFiltered ? table.reset : undefined}
            />
          }
        />
        <TablePagination
          page={result.page}
          pageCount={result.pageCount}
          total={result.total}
          from={result.from}
          to={result.to}
          noun={noun}
          onPageChange={table.setPage}
        />
      </CardContent>
    </Card>
  )
}
