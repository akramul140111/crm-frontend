'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import {
  BadgeCheckIcon,
  BadgeDollarSignIcon,
  BanknoteIcon,
  CircleDollarSignIcon,
  ClockIcon,
  EyeIcon,
  HandshakeIcon,
  PencilIcon,
  PlusIcon,
  XIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { TextField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatDate } from '@/features/super-admin/platform-control/shared/format'
import { ViewSwitch, useView, type ViewOption } from '@/features/team-admin/communications/view-switch'
import { MiniTable } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { DealDetailsDialog, FeeDetailsDialog } from '@/features/team-admin/partners/fee-details-dialogs'
import { partnerHref } from '@/features/team-admin/partners/partner-href'
import { AgreementDialog } from '@/features/team-admin/partners/partner-form-dialog'
import {
  FEE_STATUS_LABEL,
  FEE_STATUS_TONE,
  PARTNER_STATUS_LABEL,
  PARTNER_STATUS_TONE,
  dealKey,
  dealsWithAgreement,
  feeDealKey,
  feeText,
  feeTotals,
  payFeeSchema,
  usd,
  type DealFee,
} from '@/features/team-admin/partners/partner-model'
import { partnerCrumbs } from '@/features/team-admin/partners/referral-partners-page'
import {
  type ReferralFee,
  type ReferralFeeStatus,
  type ReferralPartner,
} from '@/features/team-admin/partners/partner-types'
import { useTenantPartners, type TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { feeCancelled, feePaid, feeTriggered } from '@/redux/team-admin/partners-slice'

const PAGE_SIZE = 8
const VIEWS: readonly ViewOption[] = [
  { value: 'fees', label: 'Fees', icon: BadgeDollarSignIcon },
  { value: 'deals', label: 'Deals', icon: BanknoteIcon },
  { value: 'agreements', label: 'Agreements', icon: HandshakeIcon },
]

/**
 * What the partners of the organization are paid: the fee agreement of each, the closed deals that have earned a fee and have
 * none yet, the fees made (pending, paid or cancelled) and how much is owed. A fee is earned only while the partner's fee
 * agreement is on.
 */
export function ReferralFeesPage() {
  const scope = useTenantPartners()
  if (!scope) return <ComingSoonSkeleton />
  return <FeesView scope={scope} />
}

function FeesView({ scope }: { scope: TenantPartners }) {
  const { people } = scope.leads
  const view = useView(VIEWS)
  const totals = feeTotals(scope.fees)
  const { ready, coming } = useMemo(
    () => dealsWithAgreement(scope.deals, scope.partners, scope.fees),
    [scope.deals, scope.partners, scope.fees],
  )
  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <ViewSwitch
        views={VIEWS}
        current={view}
        path={crmPath(people.crm, '/team-admin/referral-fees')}
        label="Fee views"
      />
      <PageHeader
        title="Referral Fees"
        description={`What the partners of ${people.tenantName} are paid when a deal they sent closes. Nothing is paid out from here: a fee is recorded, and marked paid once you have paid it.`}
        crumbs={partnerCrumbs(scope, 'Referral Fees')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
      />
      <StatGrid>
        <StatCard
          label="Owed"
          value={usd(totals.pendingAmount)}
          hint={`${totals.pending} pending ${totals.pending === 1 ? 'fee' : 'fees'}`}
          icon={ClockIcon}
          valueClassName={totals.pending > 0 ? 'text-warning' : undefined}
        />
        <StatCard
          label="Paid"
          value={usd(totals.paidAmount)}
          hint={`${totals.paid} ${totals.paid === 1 ? 'fee' : 'fees'}`}
          icon={BadgeCheckIcon}
        />
        <StatCard
          label="Ready for a fee"
          value={ready.length}
          hint="Closed deals with no fee yet"
          icon={CircleDollarSignIcon}
          valueClassName={ready.length > 0 ? 'text-warning' : undefined}
        />
        <StatCard
          label="Fee agreements"
          value={scope.partners.filter((p) => p.referralFeeEnabled).length}
          hint="Partners who are paid"
          icon={HandshakeIcon}
        />
      </StatGrid>
      {view === 'fees' && <FeesTable scope={scope} />}
      {view === 'deals' && <DealsView scope={scope} ready={ready} coming={coming} />}
      {view === 'agreements' && <AgreementsView scope={scope} />}
    </div>
  )
}

// --- Fees ---------------------------------------------------------------------------------------------------------

function FeesTable({ scope }: { scope: TenantPartners }) {
  const dispatch = useAppDispatch()
  const { people } = scope.leads
  const canUpdate = people.can('referral_fee:update')
  const [paying, setPaying] = useState<ReferralFee | null>(null)
  const [cancelling, setCancelling] = useState<ReferralFee | null>(null)
  const [viewing, setViewing] = useState<ReferralFee | null>(null)
  const dealOf = (f: ReferralFee) => scope.deals.find((d) => dealKey(d) === feeDealKey(f))
  const dealText = (f: ReferralFee) => {
    const d = dealOf(f)
    return d ? `${d.label} · ${d.client}` : (f.loanId ?? f.transactionId ?? '')
  }
  const table = useTableState({
    rows: scope.fees,
    searchText: (f: ReferralFee) =>
      `${scope.partnerName(f.partnerId)} ${dealText(f)} ${f.paymentReference ?? ''}`,
    filterPredicates: {
      status: (f: ReferralFee, v: string) => f.status === v,
      partner: (f: ReferralFee, v: string) => f.partnerId === v,
    },
    initialFilters: { status: ALL, partner: ALL },
    sortValues: { when: (f: ReferralFee) => Date.parse(f.triggeredAt), amount: (f: ReferralFee) => f.amount },
    initialSort: { columnId: 'when', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const menuFor = (f: ReferralFee): RowAction[] => [
    { label: 'View details', icon: EyeIcon, onSelect: () => setViewing(f) },
    ...(canUpdate && f.status === 'PENDING'
      ? [
          { label: 'Mark paid', icon: BadgeCheckIcon, separated: true, onSelect: () => setPaying(f) },
          {
            label: 'Cancel fee',
            icon: XIcon,
            destructive: true,
            onSelect: () => setCancelling(f),
          },
        ]
      : []),
  ]
  const columns: Column<ReferralFee>[] = [
    {
      id: 'partner',
      header: 'Partner',
      cell: (f) => <span className="font-medium">{scope.partnerName(f.partnerId)}</span>,
    },
    {
      id: 'deal',
      header: 'Deal',
      hideBelow: 'md',
      className: 'text-muted-foreground',
      cell: (f) => dealText(f),
    },
    {
      id: 'agreement',
      header: 'Agreement',
      hideBelow: 'xl',
      className: 'text-muted-foreground',
      cell: (f) => (f.feeType === 'FLAT' ? usd(f.feeValue) : `${f.feeValue}% of ${usd(f.basisAmount ?? 0)}`),
    },
    {
      id: 'amount',
      header: 'Fee',
      sortable: true,
      className: 'tabular-nums font-medium',
      cell: (f) => usd(f.amount),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (f) => <StatusBadge tone={FEE_STATUS_TONE[f.status]}>{FEE_STATUS_LABEL[f.status]}</StatusBadge>,
    },
    {
      id: 'when',
      header: 'Triggered',
      sortable: true,
      hideBelow: 'lg',
      className: 'text-muted-foreground whitespace-nowrap',
      cell: (f) => `${formatDate(f.triggeredAt)} · ${scope.nameOf(f.triggeredByUserId)}`,
    },
    {
      id: 'paid',
      header: 'Paid',
      hideBelow: 'xl',
      className: 'text-muted-foreground whitespace-nowrap',
      cell: (f) => (f.paidAt ? `${formatDate(f.paidAt)} · ${f.paymentReference}` : '-'),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (f) => <RowActionsMenu label={`fee of ${scope.partnerName(f.partnerId)}`} actions={menuFor(f)} />,
    },
  ]
  return (
    <>
      <div>
        <ExportButton
          rows={table.filteredRows}
          filename="referral-fees.csv"
          columns={[
            { header: 'Partner', value: (f: ReferralFee) => scope.partnerName(f.partnerId) },
            { header: 'Deal', value: (f: ReferralFee) => dealText(f) },
            { header: 'Fee type', value: (f: ReferralFee) => (f.feeType === 'FLAT' ? 'Flat' : 'Percent') },
            { header: 'Fee value', value: (f: ReferralFee) => f.feeValue },
            { header: 'Basis amount', value: (f: ReferralFee) => f.basisAmount ?? '' },
            { header: 'Amount', value: (f: ReferralFee) => f.amount },
            { header: 'Status', value: (f: ReferralFee) => FEE_STATUS_LABEL[f.status] },
            { header: 'Triggered', value: (f: ReferralFee) => f.triggeredAt.slice(0, 10) },
            { header: 'Paid', value: (f: ReferralFee) => f.paidAt?.slice(0, 10) ?? '' },
            { header: 'Payment reference', value: (f: ReferralFee) => f.paymentReference ?? '' },
          ]}
        />
      </div>
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search fees"
        searchPlaceholder="Search by partner, deal or reference"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={(Object.keys(FEE_STATUS_LABEL) as ReferralFeeStatus[]).map((s) => ({
            value: s,
            label: FEE_STATUS_LABEL[s],
          }))}
        />
        <FilterSelect
          label="Partner"
          value={table.filters.partner}
          onValueChange={(v) => table.setFilter('partner', v)}
          allLabel="All partners"
          options={scope.partners.map((p) => ({ value: p.id, label: p.fullName }))}
        />
      </FilterBar>
      <DataTable
        rows={result.rows}
        columns={columns}
        getRowId={(f) => f.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="Referral fees"
        empty={
          <EmptyResults
            icon={BadgeDollarSignIcon}
            title={scope.fees.length === 0 ? 'No fees yet' : 'No fees match'}
            description={
              scope.fees.length === 0
                ? 'When a deal a paid partner sent closes, its fee is made here.'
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
        noun="fees"
        onPageChange={table.setPage}
      />
      <FeeDetailsDialog
        scope={scope}
        fee={viewing}
        canUpdate={canUpdate}
        onPay={(f) => {
          setViewing(null)
          setPaying(f)
        }}
        onCancel={(f) => {
          setViewing(null)
          setCancelling(f)
        }}
        open={viewing !== null}
        onOpenChange={(o) => !o && setViewing(null)}
      />
      {paying && <PayDialog scope={scope} fee={paying} open onOpenChange={(o) => !o && setPaying(null)} />}
      <ConfirmDialog
        open={cancelling !== null}
        onOpenChange={(o) => !o && setCancelling(null)}
        title="Cancel this fee?"
        description="The fee is not owed any more. If the deal still has a fee agreement, it can be made again from Deals."
        confirmLabel="Cancel fee"
        destructive
        onConfirm={() => {
          if (!cancelling) return
          dispatch(feeCancelled({ id: cancelling.id, tenantId: people.tenantId }))
          notify.success(
            'Fee cancelled',
            `${scope.partnerName(cancelling.partnerId)}: changed in this session only.`,
          )
        }}
      />
    </>
  )
}

function PayDialog({
  scope,
  fee,
  open,
  onOpenChange,
}: {
  scope: TenantPartners
  fee: ReferralFee
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope.leads
  const form = useForm<z.input<typeof payFeeSchema>, unknown, z.output<typeof payFeeSchema>>({
    resolver: zodResolver(payFeeSchema),
    defaultValues: { reference: '' },
  })
  const submit = (v: z.output<typeof payFeeSchema>) => {
    dispatch(
      feePaid({
        id: fee.id,
        tenantId: people.tenantId,
        reference: v.reference,
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )
    notify.success('Fee marked paid', `${scope.partnerName(fee.partnerId)}: ${usd(fee.amount)}.`)
    onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mark this fee paid</DialogTitle>
          <DialogDescription>
            {scope.partnerName(fee.partnerId)}: {usd(fee.amount)}. Enter the reference of the payment you
            made. Nothing is paid from here.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4" aria-label="Payment">
          <FieldGroup>
            <TextField control={form.control} name="reference" label="Payment reference" autoComplete="off" />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Mark paid</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// --- Deals --------------------------------------------------------------------------------------------------------

function DealsView({ scope, ready, coming }: { scope: TenantPartners; ready: DealFee[]; coming: DealFee[] }) {
  const dispatch = useAppDispatch()
  const { people } = scope.leads
  const canCreate = people.can('referral_fee:create')
  const [making, setMaking] = useState<DealFee | null>(null)
  const [viewing, setViewing] = useState<DealFee | null>(null)
  const money = (r: DealFee) => (r.amount === null ? 'Not worked out' : usd(r.amount))
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Closed deals with no fee yet</CardTitle>
          <CardDescription>
            Deals a paid partner sent that have closed. Make the fee to record what is owed; it is worked out
            from the partner’s agreement.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MiniTable
            caption="Deals ready for a fee"
            rows={ready}
            getKey={(r) => dealKey(r.deal)}
            empty="Every closed deal that earns a fee already has one."
            columns={[
              { header: 'Deal', cell: (r) => <span className="font-medium">{r.deal.label}</span> },
              { header: 'Client', cell: (r) => r.deal.client },
              { header: 'Partner', cell: (r) => r.partner.fullName },
              { header: 'Agreement', cell: (r) => feeText(r.partner), className: 'text-muted-foreground' },
              { header: 'Closed', cell: (r) => (r.deal.closedAt ? formatDate(r.deal.closedAt) : '-') },
              { header: 'Fee', cell: (r) => money(r), className: 'tabular-nums font-medium' },
              {
                header: 'Action',
                cell: (r) => (
                  <span className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`View details of ${r.deal.label}`}
                      onClick={() => setViewing(r)}
                    >
                      <EyeIcon data-icon="inline-start" aria-hidden />
                      View details
                    </Button>
                    {canCreate && r.amount !== null && (
                      <Button
                        size="sm"
                        aria-label={`Make the fee for ${r.deal.label}`}
                        onClick={() => setMaking(r)}
                      >
                        <PlusIcon data-icon="inline-start" aria-hidden />
                        Make fee
                      </Button>
                    )}
                  </span>
                ),
              },
            ]}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Deals that will earn a fee</CardTitle>
          <CardDescription>
            Deals a paid partner sent that have not closed yet, with what they would earn.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MiniTable
            caption="Deals that will earn a fee"
            rows={coming}
            getKey={(r) => dealKey(r.deal)}
            empty="No open deal from a paid partner."
            columns={[
              { header: 'Deal', cell: (r) => <span className="font-medium">{r.deal.label}</span> },
              { header: 'Client', cell: (r) => r.deal.client },
              { header: 'Partner', cell: (r) => r.partner.fullName },
              {
                header: 'Status',
                cell: (r) =>
                  r.deal.status.charAt(0) + r.deal.status.slice(1).toLowerCase().replace(/_/g, ' '),
              },
              { header: 'Would earn', cell: (r) => money(r), className: 'tabular-nums' },
              {
                header: 'Action',
                cell: (r) => (
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={`View details of ${r.deal.label}`}
                    onClick={() => setViewing(r)}
                  >
                    <EyeIcon data-icon="inline-start" aria-hidden />
                    View details
                  </Button>
                ),
              },
            ]}
          />
        </CardContent>
      </Card>
      <DealDetailsDialog
        scope={scope}
        row={viewing}
        canCreate={
          canCreate && viewing !== null && ready.some((r) => dealKey(r.deal) === dealKey(viewing.deal))
        }
        onMakeFee={(r) => {
          setViewing(null)
          setMaking(r)
        }}
        open={viewing !== null}
        onOpenChange={(o) => !o && setViewing(null)}
      />
      <ConfirmDialog
        open={making !== null}
        onOpenChange={(o) => !o && setMaking(null)}
        title="Make this fee?"
        description={
          making
            ? `${making.partner.fullName} earns ${money(making)} on ${making.deal.label} (${feeText(making.partner)}). It is recorded as pending until you mark it paid.`
            : ''
        }
        confirmLabel="Make fee"
        onConfirm={() => {
          if (!making) return
          dispatch(
            feeTriggered({
              tenantId: people.tenantId,
              partnerId: making.partner.id,
              dealKind: making.deal.kind,
              dealId: making.deal.id,
              basisAmount: making.deal.basisAmount,
              byUserId: people.actorId,
              at: communicationNowIso(),
            }),
          )
          notify.success('Fee made', `${making.partner.fullName}: ${money(making)}, pending.`)
        }}
      />
    </>
  )
}

// --- Agreements ---------------------------------------------------------------------------------------------------

function AgreementsView({ scope }: { scope: TenantPartners }) {
  const { people } = scope.leads
  const canUpdate = people.can('referral_fee:update')
  const [editing, setEditing] = useState<ReferralPartner | null>(null)
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Fee agreements</CardTitle>
          <CardDescription>
            Which partners are paid, and how much. Changing an agreement does not change fees that were
            already made.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MiniTable
            caption="Fee agreements"
            rows={scope.partners}
            getKey={(p) => p.id}
            empty="You have no partners yet."
            columns={[
              { header: 'Partner', cell: (p) => <span className="font-medium">{p.fullName}</span> },
              {
                header: 'Status',
                cell: (p) => (
                  <StatusBadge tone={PARTNER_STATUS_TONE[p.status]}>
                    {PARTNER_STATUS_LABEL[p.status]}
                  </StatusBadge>
                ),
              },
              { header: 'Agreement', cell: (p) => feeText(p) },
              {
                header: 'Owed',
                cell: (p) => usd(feeTotals(scope.fees.filter((f) => f.partnerId === p.id)).pendingAmount),
                className: 'tabular-nums',
              },
              {
                header: 'Paid',
                cell: (p) => usd(feeTotals(scope.fees.filter((f) => f.partnerId === p.id)).paidAmount),
                className: 'tabular-nums',
              },
              {
                header: 'Action',
                cell: (p) => (
                  <span className="flex flex-wrap gap-2">
                    <Link
                      href={partnerHref(people.crm, p.id)}
                      aria-label={`View details of ${p.fullName}`}
                      className={buttonVariants({ variant: 'outline', size: 'sm' })}
                    >
                      <EyeIcon data-icon="inline-start" aria-hidden />
                      View details
                    </Link>
                    {canUpdate && (
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Change the agreement of ${p.fullName}`}
                        onClick={() => setEditing(p)}
                      >
                        <PencilIcon data-icon="inline-start" aria-hidden />
                        Change
                      </Button>
                    )}
                  </span>
                ),
              },
            ]}
          />
        </CardContent>
      </Card>
      {editing && (
        <AgreementDialog scope={scope} partner={editing} open onOpenChange={(o) => !o && setEditing(null)} />
      )}
    </>
  )
}
