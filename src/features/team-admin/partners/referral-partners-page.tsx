'use client'

import {
  BadgeDollarSignIcon,
  EyeIcon,
  HandshakeIcon,
  HistoryIcon,
  PencilIcon,
  PlusIcon,
  SendIcon,
  UsersRoundIcon,
  UserRoundCheckIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatAgo } from '@/features/super-admin/platform-control/shared/format'
import { ViewSwitch, useView, type ViewOption } from '@/features/team-admin/communications/view-switch'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { AgreementDialog, PartnerFormDialog } from '@/features/team-admin/partners/partner-form-dialog'
import { partnerHref } from '@/features/team-admin/partners/partner-href'
import {
  PARTNER_STATUS_LABEL,
  PARTNER_STATUS_TONE,
  PARTNER_TYPE_LABEL,
  PORTAL_LABEL,
  PORTAL_TONE,
  feeText,
} from '@/features/team-admin/partners/partner-model'
import {
  PARTNER_STATUSES,
  PARTNER_TYPES,
  PORTAL_STATUSES,
  type ReferralPartner,
} from '@/features/team-admin/partners/partner-types'
import { ActivityView, OutboundView } from '@/features/team-admin/partners/partner-views'
import {
  PartnerConfirmDialog,
  usePartnerActions,
  type PartnerConfirm,
} from '@/features/team-admin/partners/use-partner-actions'
import { useTenantPartners, type TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'
import { peopleCrumbs } from '@/features/team-admin/people/use-tenant-people'

const PAGE_SIZE = 10
const VIEWS: readonly ViewOption[] = [
  { value: 'partners', label: 'Partners', icon: HandshakeIcon },
  { value: 'outbound', label: 'Referred out', icon: SendIcon },
  { value: 'activity', label: 'Activity', icon: HistoryIcon },
]

/** The crumbs of a Partners & Lenders page. */
export const partnerCrumbs = (scope: TenantPartners, page: string) => [
  ...peopleCrumbs(scope.leads.people.crm, page).slice(0, 1),
  { label: 'Partners & Lenders' },
  { label: page },
]

/**
 * The brokers and referral partners of the organization: who they are, who gets their leads, whether they are paid a fee, their
 * portal access and how their leads have done, the leads the team sent to them, and everything that happened on their account.
 */
export function ReferralPartnersPage() {
  const scope = useTenantPartners()
  if (!scope) return <ComingSoonSkeleton />
  return <PartnersView scope={scope} />
}

function PartnersView({ scope }: { scope: TenantPartners }) {
  const router = useRouter()
  const actions = usePartnerActions(scope)
  const { people } = scope.leads
  const view = useView(VIEWS)
  const canCreate = people.can('referral_partner:create')
  const canUpdate = people.can('referral_partner:update')
  const canFee = people.can('referral_fee:update')
  const [form, setForm] = useState<{ partner: ReferralPartner | null } | null>(null)
  const [agreement, setAgreement] = useState<ReferralPartner | null>(null)
  const [confirm, setConfirm] = useState<PartnerConfirm | null>(null)

  const leadsSent = scope.partners.reduce((n, p) => n + scope.leadsOf(p.id).length, 0)
  const table = useTableState({
    rows: scope.partners,
    searchText: (p: ReferralPartner) =>
      `${p.fullName} ${p.companyName ?? ''} ${p.email} ${scope.nameOf(p.assignedUserId)}`,
    filterPredicates: {
      status: (p: ReferralPartner, v: string) => p.status === v,
      type: (p: ReferralPartner, v: string) => p.partnerType === v,
      portal: (p: ReferralPartner, v: string) => p.portalAccessStatus === v,
      fee: (p: ReferralPartner, v: string) => (v === 'yes' ? p.referralFeeEnabled : !p.referralFeeEnabled),
    },
    initialFilters: { status: ALL, type: ALL, portal: ALL, fee: ALL },
    sortValues: {
      name: (p: ReferralPartner) => p.fullName,
      leads: (p: ReferralPartner) => scope.leadsOf(p.id).length,
      login: (p: ReferralPartner) => (p.lastLoginAt ? Date.parse(p.lastLoginAt) : 0),
    },
    initialSort: { columnId: 'name', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table

  const menuFor = (p: ReferralPartner): RowAction[] => {
    const items: RowAction[] = [
      { label: 'Open', icon: EyeIcon, onSelect: () => router.push(partnerHref(people.crm, p.id)) },
    ]
    if (canUpdate) items.push({ label: 'Edit', icon: PencilIcon, onSelect: () => setForm({ partner: p }) })
    if (canFee)
      items.push({ label: 'Fee agreement', icon: BadgeDollarSignIcon, onSelect: () => setAgreement(p) })
    return [...items, ...actions.standingItems(p, setConfirm)]
  }

  const columns: Column<ReferralPartner>[] = [
    {
      id: 'name',
      header: 'Partner',
      sortable: true,
      cell: (p) => (
        <Link href={partnerHref(people.crm, p.id)} className="flex min-w-0 flex-col text-left">
          <span className="text-primary font-medium underline-offset-4 hover:underline">{p.fullName}</span>
          <span className="text-muted-foreground max-w-56 truncate text-xs">{p.companyName ?? p.email}</span>
        </Link>
      ),
    },
    { id: 'type', header: 'Type', hideBelow: 'md', cell: (p) => PARTNER_TYPE_LABEL[p.partnerType] },
    {
      id: 'status',
      header: 'Status',
      cell: (p) => (
        <StatusBadge tone={PARTNER_STATUS_TONE[p.status]}>{PARTNER_STATUS_LABEL[p.status]}</StatusBadge>
      ),
    },
    {
      id: 'assignee',
      header: 'Gets their leads',
      hideBelow: 'lg',
      cell: (p) => scope.nameOf(p.assignedUserId),
    },
    {
      id: 'fee',
      header: 'Fee',
      hideBelow: 'xl',
      className: 'text-muted-foreground',
      cell: (p) => feeText(p),
    },
    {
      id: 'portal',
      header: 'Portal',
      hideBelow: 'xl',
      cell: (p) => (
        <StatusBadge tone={PORTAL_TONE[p.portalAccessStatus]}>
          {PORTAL_LABEL[p.portalAccessStatus]}
        </StatusBadge>
      ),
    },
    {
      id: 'leads',
      header: 'Leads',
      sortable: true,
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (p) => scope.leadsOf(p.id).length,
    },
    {
      id: 'login',
      header: 'Last sign-in',
      sortable: true,
      hideBelow: '2xl',
      className: 'text-muted-foreground whitespace-nowrap',
      cell: (p) => (p.lastLoginAt ? formatAgo(p.lastLoginAt, scope.now) : 'Never'),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (p) => <RowActionsMenu label={p.fullName} actions={menuFor(p)} />,
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <ViewSwitch
        views={VIEWS}
        current={view}
        path={crmPath(people.crm, '/team-admin/referral-partners')}
        label="Partner views"
      />
      <PageHeader
        title="Referral Partners"
        description={`The brokers and referral partners who send leads to ${people.tenantName}: who they are, who gets their leads, their fee and their portal access.`}
        crumbs={partnerCrumbs(scope, 'Referral Partners')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canCreate && (
            <Button onClick={() => setForm({ partner: null })}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              New partner
            </Button>
          )
        }
      />
      <StatGrid>
        <StatCard
          label="Partners"
          value={scope.partners.length}
          hint="Of your account"
          icon={HandshakeIcon}
        />
        <StatCard
          label="Active"
          value={scope.partners.filter((p) => p.status === 'ACTIVE').length}
          hint="Sending leads"
          icon={UserRoundCheckIcon}
        />
        <StatCard
          label="Paid a fee"
          value={scope.partners.filter((p) => p.referralFeeEnabled).length}
          hint="With a fee agreement"
          icon={BadgeDollarSignIcon}
        />
        <StatCard label="Leads sent" value={leadsSent} hint="By all partners" icon={UsersRoundIcon} />
      </StatGrid>

      {view === 'outbound' && <OutboundView scope={scope} />}
      {view === 'activity' && <ActivityView scope={scope} />}
      {view === 'partners' && (
        <>
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search partners"
            searchPlaceholder="Search by name, company, email or person"
            canReset={table.isFiltered}
            onReset={table.reset}
          >
            <FilterSelect
              label="Status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={PARTNER_STATUSES.map((s) => ({ value: s, label: PARTNER_STATUS_LABEL[s] }))}
            />
            <FilterSelect
              label="Type"
              value={table.filters.type}
              onValueChange={(v) => table.setFilter('type', v)}
              allLabel="All types"
              options={PARTNER_TYPES.map((t) => ({ value: t, label: PARTNER_TYPE_LABEL[t] }))}
            />
            <FilterSelect
              label="Portal"
              value={table.filters.portal}
              onValueChange={(v) => table.setFilter('portal', v)}
              allLabel="Any portal status"
              options={PORTAL_STATUSES.map((s) => ({ value: s, label: PORTAL_LABEL[s] }))}
            />
            <FilterSelect
              label="Fee"
              value={table.filters.fee}
              onValueChange={(v) => table.setFilter('fee', v)}
              allLabel="With or without a fee"
              options={[
                { value: 'yes', label: 'Paid a fee' },
                { value: 'no', label: 'No fee' },
              ]}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(p) => p.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption="Referral partners"
            empty={
              <EmptyResults
                icon={HandshakeIcon}
                title={scope.partners.length === 0 ? 'No partners yet' : 'No partners match'}
                description={
                  scope.partners.length === 0
                    ? 'Add your first broker or referral partner.'
                    : 'Nothing matches the search and filters.'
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
            noun="partners"
            onPageChange={table.setPage}
          />
        </>
      )}

      <PartnerFormDialog
        scope={scope}
        partner={form?.partner ?? null}
        open={form !== null}
        onOpenChange={(o) => !o && setForm(null)}
      />
      {agreement && (
        <AgreementDialog
          scope={scope}
          partner={agreement}
          open
          onOpenChange={(o) => !o && setAgreement(null)}
        />
      )}
      <PartnerConfirmDialog
        confirm={confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        actions={actions}
      />
    </div>
  )
}
