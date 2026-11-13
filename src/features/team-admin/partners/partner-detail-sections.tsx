'use client'

import { BadgeDollarSignIcon, NotebookPenIcon, UsersRoundIcon } from 'lucide-react'
import Link from 'next/link'
import { useMemo } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Button } from '@/components/ui/button'
import { formatAgo, formatDate, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { FieldGrid, MiniTable, SectionCard } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import { loanFileHref } from '@/features/team-admin/leads-crm/loan-files/loan-file-href'
import { LeadStatusBadge } from '@/features/team-admin/leads-crm/leads/leads-ui'
import { STATUS_LABEL } from '@/features/team-admin/leads-crm/leads-data'
import { recordHref } from '@/features/team-admin/leads-crm/listings/record-ui'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import { leadStatusMix, noteLines, partnerDealRows } from '@/features/team-admin/partners/partner-detail-data'
import {
  ACTIVITY_LABEL,
  FEE_STATUS_LABEL,
  FEE_STATUS_TONE,
  OUTCOME_LABEL,
  OUTCOME_TONE,
  PORTAL_LABEL,
  PORTAL_TONE,
  feeText,
  usd,
  type PartnerStats,
} from '@/features/team-admin/partners/partner-model'
import type {
  PartnerActivity,
  ReferralFee,
  ReferralPartner,
} from '@/features/team-admin/partners/partner-types'
import type { TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'
import { cn } from '@/lib/utils'

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** A deal's link: the loan file page in the Mortgage CRM, the deal page in the Realtor CRM. */
function DealLink({
  scope,
  loanId,
  transactionId,
}: {
  scope: TenantPartners
  loanId: string | null
  transactionId: string | null
}) {
  const crm = scope.leads.people.crm
  const label = loanId ? scope.loanName(loanId).split(' · ')[0] : (transactionId ?? 'Deal')
  const href = loanId
    ? loanFileHref(crm, loanId)
    : transactionId
      ? recordHref(crm, 'transactions', transactionId)
      : null
  return href ? (
    <Link href={href} className="text-primary font-medium underline-offset-4 hover:underline">
      {label}
    </Link>
  ) : (
    <span>{label}</span>
  )
}

// --- Activity -----------------------------------------------------------------------------------------------------

/** What happened on a partner's account, newest first, as a list with the time of each. */
export function ActivityTimeline({
  scope,
  items,
  label,
}: {
  scope: TenantPartners
  items: readonly PartnerActivity[]
  label: string
}) {
  if (items.length === 0)
    return <p className="text-muted-foreground text-sm">Nothing has been recorded yet.</p>
  return (
    <ol className="flex flex-col" aria-label={label}>
      {items.map((a, index) => (
        <li key={a.id} className="relative flex gap-4 pb-5 last:pb-0">
          {index < items.length - 1 && (
            <span aria-hidden className="bg-border absolute top-5 bottom-0 left-[0.4375rem] w-px" />
          )}
          <span
            aria-hidden
            className="bg-primary/15 ring-primary relative z-10 mt-1 size-3.5 shrink-0 rounded-full ring-2"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="text-sm font-medium">{ACTIVITY_LABEL[a.activityType]}</span>
              <time
                dateTime={a.occurredAt}
                className="text-muted-foreground text-xs"
                title={formatDateTime(a.occurredAt)}
              >
                {formatAgo(a.occurredAt, scope.now)}
              </time>
            </div>
            <p className="text-muted-foreground text-xs break-words">{a.details}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

// --- Overview -----------------------------------------------------------------------------------------------------

export function OverviewTab({
  scope,
  partner,
  leads,
  stats,
  fees,
  activity,
  onNote,
  onAgreement,
}: {
  scope: TenantPartners
  partner: ReferralPartner
  leads: readonly LeadRecord[]
  stats: PartnerStats
  fees: readonly ReferralFee[]
  activity: readonly PartnerActivity[]
  /** Opens the note form; undefined when the person may not add notes. */
  onNote?: () => void
  /** Opens the fee agreement form; undefined when the person may not change it. */
  onAgreement?: () => void
}) {
  const mix = useMemo(() => leadStatusMix(leads), [leads])
  const notes = noteLines(partner.internalNotes)
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <SectionCard
          id="partner-results"
          title="Lead results"
          description={
            stats.conversion === null
              ? 'How the leads this partner sent have gone.'
              : `${stats.converted} of ${stats.leads} leads converted (${stats.conversion}%).`
          }
        >
          {mix.length === 0 ? (
            <p className="text-muted-foreground text-sm">This partner has not sent a lead yet.</p>
          ) : (
            <ul className="flex flex-col gap-3" aria-label="Leads by status">
              {mix.map((m) => (
                <li key={m.status} className="grid grid-cols-[7.5rem_minmax(0,1fr)_2rem] items-center gap-3">
                  <span className="text-sm">{STATUS_LABEL[m.status]}</span>
                  <span aria-hidden className="bg-muted h-2 overflow-hidden rounded-full">
                    <span
                      className={cn(
                        'bg-primary block h-full rounded-full',
                        m.status === 'CONVERTED' && 'bg-success',
                      )}
                      style={{ width: `${Math.max(m.share * 100, 6)}%` }}
                    />
                  </span>
                  <span className="text-right text-sm font-medium tabular-nums">{m.count}</span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <SectionCard
          id="partner-recent"
          title="Recent activity"
          description="The latest things on this account."
        >
          <ActivityTimeline scope={scope} items={activity.slice(0, 5)} label="Recent activity" />
        </SectionCard>
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        <SectionCard id="partner-profile" title="Profile">
          <FieldGrid
            className="sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-1"
            items={[
              { label: 'Email', value: partner.email },
              { label: 'Phone', value: partner.phone },
              { label: 'License', value: partner.licenseNumber },
              { label: 'Gets their leads', value: scope.nameOf(partner.assignedUserId) },
              {
                label: 'Portal access',
                value: (
                  <StatusBadge tone={PORTAL_TONE[partner.portalAccessStatus]}>
                    {PORTAL_LABEL[partner.portalAccessStatus]}
                  </StatusBadge>
                ),
              },
              {
                label: 'Last sign-in',
                value: partner.lastLoginAt ? formatAgo(partner.lastLoginAt, scope.now) : 'Never',
              },
              {
                label: 'Added',
                value: `${formatDate(partner.createdAt)} by ${scope.nameOf(partner.createdByUserId)}`,
              },
            ]}
          />
        </SectionCard>

        <SectionCard
          id="partner-agreement"
          title="Fee agreement"
          action={
            onAgreement && (
              <Button size="sm" variant="outline" onClick={onAgreement}>
                <BadgeDollarSignIcon data-icon="inline-start" aria-hidden />
                Change
              </Button>
            )
          }
        >
          <p className="text-lg font-semibold">{feeText(partner)}</p>
          <dl className="grid grid-cols-2 gap-3">
            <div className="bg-muted/50 rounded-lg p-3">
              <dt className="text-muted-foreground text-xs">Paid</dt>
              <dd className="text-sm font-semibold tabular-nums">{usd(stats.feesPaid)}</dd>
            </div>
            <div className="bg-muted/50 rounded-lg p-3">
              <dt className="text-muted-foreground text-xs">Pending</dt>
              <dd className="text-sm font-semibold tabular-nums">{usd(stats.feesPending)}</dd>
            </div>
          </dl>
          <p className="text-muted-foreground text-xs">
            {plural(fees.filter((f) => f.status !== 'CANCELLED').length, 'fee')} made. A fee keeps the amount
            it was made with.
          </p>
        </SectionCard>

        <SectionCard
          id="partner-notes"
          title="Internal notes"
          description="Only your team sees these."
          action={
            onNote && (
              <Button size="sm" variant="outline" onClick={onNote}>
                <NotebookPenIcon data-icon="inline-start" aria-hidden />
                Add a note
              </Button>
            )
          }
        >
          {notes.length === 0 ? (
            <p className="text-muted-foreground text-sm">No notes yet.</p>
          ) : (
            <ul className="flex flex-col gap-2" aria-label="Notes">
              {notes.map((n, i) => (
                <li key={`${i}-${n}`} className="bg-muted/50 rounded-lg px-3 py-2 text-sm break-words">
                  {n}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  )
}

// --- Leads --------------------------------------------------------------------------------------------------------

const PAGE_SIZE = 10
const LEAD_FILTER_STATUSES = [
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'APPOINTMENT_SET',
  'NURTURE',
  'CONVERTED',
  'DEAD',
] as const

/** The leads this partner sent, searchable and filtered by status, each opening its lead page. */
export function LeadsTab({ scope, leads }: { scope: TenantPartners; leads: readonly LeadRecord[] }) {
  const crm = scope.leads.people.crm
  const rows = useMemo(() => leads.filter((l) => l.status !== 'MERGED'), [leads])
  const table = useTableState({
    rows,
    searchText: (l: LeadRecord) => `${l.contactName} ${l.intent} ${scope.nameOf(l.primaryAgentUserId)}`,
    filterPredicates: { status: (l: LeadRecord, v: string) => l.status === v },
    initialFilters: { status: ALL },
    sortValues: {
      lead: (l: LeadRecord) => l.contactName,
      sent: (l: LeadRecord) => Date.parse(l.createdAt),
      value: (l: LeadRecord) => l.estimatedValue ?? 0,
    },
    initialSort: { columnId: 'sent', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const columns: Column<LeadRecord>[] = [
    {
      id: 'lead',
      header: 'Lead',
      sortable: true,
      cell: (l) => (
        <Link
          href={leadHref(crm, l.id)}
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          {l.contactName}
        </Link>
      ),
    },
    { id: 'status', header: 'Status', cell: (l) => <LeadStatusBadge status={l.status} /> },
    { id: 'owner', header: 'Gets it', hideBelow: 'md', cell: (l) => scope.nameOf(l.primaryAgentUserId) },
    {
      id: 'sent',
      header: 'Sent',
      sortable: true,
      hideBelow: 'md',
      className: 'whitespace-nowrap',
      cell: (l) => formatDate(l.createdAt),
    },
    {
      id: 'value',
      header: 'Value',
      sortable: true,
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (l) => (l.estimatedValue == null ? '—' : usd(l.estimatedValue)),
    },
  ]
  return (
    <div className="flex flex-col gap-4">
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search leads"
        searchPlaceholder="Search by name or owner"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={LEAD_FILTER_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
        />
      </FilterBar>
      <DataTable
        rows={result.rows}
        columns={columns}
        getRowId={(l) => l.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="Leads sent by the partner"
        empty={
          <EmptyResults
            icon={UsersRoundIcon}
            title={rows.length === 0 ? 'No leads sent yet' : 'No leads match'}
            description={
              rows.length === 0
                ? 'Leads this partner sends will appear here.'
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
        noun="leads"
        onPageChange={table.setPage}
      />
    </div>
  )
}

// --- Deals --------------------------------------------------------------------------------------------------------

/** The loans (Mortgage) or deals (Realtor) the partner sent, with the fee each earned or is expected to earn. */
export function DealsTab({ scope, partner }: { scope: TenantPartners; partner: ReferralPartner }) {
  const rows = useMemo(
    () => partnerDealRows(partner, scope.deals, scope.fees),
    [partner, scope.deals, scope.fees],
  )
  const crm = scope.leads.people.crm
  const basis = crm === 'mortgage' ? 'Loan amount' : 'Gross commission'
  return (
    <SectionCard
      id="partner-deals"
      title={crm === 'mortgage' ? 'Loan files they sent' : 'Deals they sent'}
      description="Closed deals first. A fee is earned once the deal closes."
    >
      <MiniTable
        caption="Deals of the partner"
        rows={rows}
        getKey={(r) => `${r.deal.kind}:${r.deal.id}`}
        empty="No loan or deal came from this partner yet."
        columns={[
          {
            header: crm === 'mortgage' ? 'Loan file' : 'Deal',
            cell: (r) => (
              <DealLink
                scope={scope}
                loanId={r.deal.kind === 'LOAN' ? r.deal.id : null}
                transactionId={r.deal.kind === 'TRANSACTION' ? r.deal.id : null}
              />
            ),
          },
          { header: 'Client', cell: (r) => r.deal.client },
          {
            header: 'Status',
            cell: (r) => (
              <StatusBadge tone={r.deal.closed ? 'success' : 'info'}>
                {r.deal.status.charAt(0) + r.deal.status.slice(1).toLowerCase().replace(/_/g, ' ')}
              </StatusBadge>
            ),
          },
          { header: basis, cell: (r) => usd(r.deal.basisAmount), className: 'tabular-nums' },
          {
            header: 'Fee',
            cell: (r) =>
              r.fee && r.fee.status !== 'CANCELLED' ? (
                <span className="flex flex-wrap items-center gap-2">
                  <span className="tabular-nums">{usd(r.fee.amount)}</span>
                  <StatusBadge tone={FEE_STATUS_TONE[r.fee.status]}>
                    {FEE_STATUS_LABEL[r.fee.status]}
                  </StatusBadge>
                </span>
              ) : r.expected !== null ? (
                <span className="text-muted-foreground tabular-nums">
                  {r.deal.closed ? 'Ready: ' : 'Expected: '}
                  {usd(r.expected)}
                </span>
              ) : (
                <span className="text-muted-foreground">No fee</span>
              ),
          },
        ]}
      />
    </SectionCard>
  )
}

// --- Fees ---------------------------------------------------------------------------------------------------------

/** Every fee of the partner with what is paid, pending and cancelled. */
export function FeesTab({ scope, fees }: { scope: TenantPartners; fees: readonly ReferralFee[] }) {
  const sorted = useMemo(
    () => [...fees].sort((a, b) => Date.parse(b.triggeredAt) - Date.parse(a.triggeredAt)),
    [fees],
  )
  return (
    <SectionCard
      id="partner-fees"
      title="Fees"
      description="Each fee keeps the amount it was made with, even if the agreement changes later."
    >
      <MiniTable
        caption="Fees of the partner"
        rows={sorted}
        getKey={(f) => f.id}
        empty="No fee has been earned."
        columns={[
          {
            header: 'Deal',
            cell: (f) => <DealLink scope={scope} loanId={f.loanId} transactionId={f.transactionId} />,
          },
          { header: 'Amount', cell: (f) => usd(f.amount), className: 'tabular-nums' },
          {
            header: 'Status',
            cell: (f) => (
              <StatusBadge tone={FEE_STATUS_TONE[f.status]}>{FEE_STATUS_LABEL[f.status]}</StatusBadge>
            ),
          },
          { header: 'Made', cell: (f) => formatDate(f.triggeredAt) },
          { header: 'Paid', cell: (f) => (f.paidAt ? formatDate(f.paidAt) : '—') },
          { header: 'Payment reference', cell: (f) => f.paymentReference ?? '—' },
        ]}
      />
    </SectionCard>
  )
}

// --- Referred out -------------------------------------------------------------------------------------------------

/** The borrowers and buyers the team sent to this partner, and how each referral turned out. */
export function ReferredOutTab({ scope, partner }: { scope: TenantPartners; partner: ReferralPartner }) {
  const crm = scope.leads.people.crm
  const rows = scope.outbound
    .filter((o) => o.partnerId === partner.id)
    .sort((a, b) => Date.parse(b.referredAt) - Date.parse(a.referredAt))
  return (
    <SectionCard
      id="partner-outbound"
      title="Referred to this partner"
      description="Leads your team sent to them, and what came of each."
    >
      <MiniTable
        caption="Leads referred to the partner"
        rows={rows}
        getKey={(o) => o.id}
        empty="Your team has not sent this partner a lead."
        columns={[
          {
            header: 'Lead',
            cell: (o) => (
              <Link
                href={leadHref(crm, o.leadId)}
                className="text-primary font-medium underline-offset-4 hover:underline"
              >
                {scope.leads.nameOfLead(o.leadId)}
              </Link>
            ),
          },
          { header: 'Sent by', cell: (o) => scope.nameOf(o.fromUserId) },
          { header: 'Sent', cell: (o) => formatDate(o.referredAt) },
          {
            header: 'Outcome',
            cell: (o) => <StatusBadge tone={OUTCOME_TONE[o.outcome]}>{OUTCOME_LABEL[o.outcome]}</StatusBadge>,
          },
          { header: 'Answered', cell: (o) => (o.outcomeAt ? formatDate(o.outcomeAt) : '—') },
          { header: 'Notes', cell: (o) => o.notes ?? '—' },
        ]}
      />
    </SectionCard>
  )
}

// --- Activity -----------------------------------------------------------------------------------------------------

/** Everything that happened on the partner's account, newest first. */
export function ActivityTab({
  scope,
  activity,
}: {
  scope: TenantPartners
  activity: readonly PartnerActivity[]
}) {
  return (
    <SectionCard
      id="partner-activity"
      title="Activity"
      description="Leads, sign-ins, status and access changes, notes and fees."
    >
      <ActivityTimeline scope={scope} items={activity} label="Partner activity" />
    </SectionCard>
  )
}
