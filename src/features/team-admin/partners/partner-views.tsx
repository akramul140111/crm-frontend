'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import {
  CheckCheckIcon,
  CircleCheckBigIcon,
  CircleXIcon,
  HistoryIcon,
  PlusIcon,
  RotateCcwIcon,
  SendIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { SelectField, TextareaField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { formatDate, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import {
  ACTIVITY_LABEL,
  OUTCOME_LABEL,
  OUTCOME_TONE,
  outboundSchema,
} from '@/features/team-admin/partners/partner-model'
import {
  OUTBOUND_OUTCOMES,
  type ActivityType,
  type OutboundOutcome,
  type OutboundReferral,
  type PartnerActivity,
} from '@/features/team-admin/partners/partner-types'
import type { TenantPartners } from '@/features/team-admin/partners/use-tenant-partners'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { outboundOutcomeSet, outboundReferred } from '@/redux/team-admin/partners-slice'

const PAGE_SIZE = 8

// --- Outbound referrals ------------------------------------------------------------------------------------------------

/**
 * The borrowers and buyers the team sent to a partner, and how each referral turned out. A lead can be sent to an active
 * partner, and the outcome is updated as the partner answers.
 */
export function OutboundView({ scope }: { scope: TenantPartners }) {
  const dispatch = useAppDispatch()
  const { people } = scope.leads
  const canUpdate = people.can('referral_partner:update')
  const [sending, setSending] = useState(false)
  const leadName = (id: string) => scope.leads.nameOfLead(id)
  const table = useTableState({
    rows: scope.outbound,
    searchText: (o: OutboundReferral) =>
      `${leadName(o.leadId)} ${scope.partnerName(o.partnerId)} ${o.notes ?? ''}`,
    filterPredicates: {
      outcome: (o: OutboundReferral, v: string) => o.outcome === v,
      partner: (o: OutboundReferral, v: string) => o.partnerId === v,
    },
    initialFilters: { outcome: ALL, partner: ALL },
    sortValues: { when: (o: OutboundReferral) => Date.parse(o.referredAt) },
    initialSort: { columnId: 'when', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const set = (o: OutboundReferral, outcome: OutboundOutcome) => {
    dispatch(outboundOutcomeSet({ id: o.id, tenantId: people.tenantId, outcome, at: communicationNowIso() }))
    notify.success('Referral updated', `${leadName(o.leadId)}: ${OUTCOME_LABEL[outcome].toLowerCase()}.`)
  }
  const menuFor = (o: OutboundReferral): RowAction[] => {
    if (!canUpdate) return []
    const actions: RowAction[] = []
    if (o.outcome !== 'ACCEPTED')
      actions.push({ label: 'Mark accepted', icon: CheckCheckIcon, onSelect: () => set(o, 'ACCEPTED') })
    if (o.outcome !== 'CLOSED')
      actions.push({ label: 'Mark closed', icon: CircleCheckBigIcon, onSelect: () => set(o, 'CLOSED') })
    if (o.outcome !== 'DECLINED')
      actions.push({
        label: 'Mark declined',
        icon: CircleXIcon,
        destructive: true,
        onSelect: () => set(o, 'DECLINED'),
      })
    if (o.outcome !== 'PENDING')
      actions.push({
        label: 'Back to waiting',
        icon: RotateCcwIcon,
        separated: true,
        onSelect: () => set(o, 'PENDING'),
      })
    return actions
  }
  const columns: Column<OutboundReferral>[] = [
    {
      id: 'lead',
      header: 'Lead',
      cell: (o) => (
        <Link
          className="text-primary font-medium underline-offset-4 hover:underline"
          href={leadHref(people.crm, o.leadId)}
        >
          {leadName(o.leadId)}
        </Link>
      ),
    },
    { id: 'partner', header: 'Sent to', cell: (o) => scope.partnerName(o.partnerId) },
    { id: 'from', header: 'Sent by', hideBelow: 'lg', cell: (o) => scope.nameOf(o.fromUserId) },
    {
      id: 'when',
      header: 'Sent',
      sortable: true,
      hideBelow: 'md',
      className: 'whitespace-nowrap',
      cell: (o) => formatDate(o.referredAt),
    },
    {
      id: 'outcome',
      header: 'Outcome',
      cell: (o) => <StatusBadge tone={OUTCOME_TONE[o.outcome]}>{OUTCOME_LABEL[o.outcome]}</StatusBadge>,
    },
    {
      id: 'answered',
      header: 'Answered',
      hideBelow: 'xl',
      className: 'text-muted-foreground whitespace-nowrap',
      cell: (o) => (o.outcomeAt ? formatDate(o.outcomeAt) : '-'),
    },
    {
      id: 'notes',
      header: 'Notes',
      hideBelow: '2xl',
      className: 'text-muted-foreground',
      cell: (o) => o.notes ?? '-',
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (o) =>
        menuFor(o).length > 0 ? (
          <RowActionsMenu label={`referral of ${leadName(o.leadId)}`} actions={menuFor(o)} />
        ) : null,
    },
  ]
  return (
    <>
      {canUpdate && (
        <div>
          <Button onClick={() => setSending(true)}>
            <SendIcon data-icon="inline-start" aria-hidden />
            Refer a lead
          </Button>
        </div>
      )}
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search referrals"
        searchPlaceholder="Search by lead, partner or note"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Outcome"
          value={table.filters.outcome}
          onValueChange={(v) => table.setFilter('outcome', v)}
          allLabel="Any outcome"
          options={OUTBOUND_OUTCOMES.map((o) => ({ value: o, label: OUTCOME_LABEL[o] }))}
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
        getRowId={(o) => o.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="Outbound referrals"
        empty={
          <EmptyResults
            icon={SendIcon}
            title={scope.outbound.length === 0 ? 'No referrals sent' : 'No referrals match'}
            description={
              scope.outbound.length === 0
                ? 'Leads your team sends to a partner appear here.'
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
        noun="referrals"
        onPageChange={table.setPage}
      />
      <ReferDialog scope={scope} open={sending} onOpenChange={setSending} />
    </>
  )
}

function ReferDialog({
  scope,
  open,
  onOpenChange,
}: {
  scope: TenantPartners
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const dispatch = useAppDispatch()
  const { people } = scope.leads
  const form = useForm<z.input<typeof outboundSchema>, unknown, z.output<typeof outboundSchema>>({
    resolver: zodResolver(outboundSchema),
    defaultValues: { leadId: '', partnerId: '', notes: '' },
  })
  const submit = (v: z.output<typeof outboundSchema>) => {
    if (
      scope.outbound.some(
        (o) => o.leadId === v.leadId && o.partnerId === v.partnerId && o.outcome === 'PENDING',
      )
    ) {
      form.setError('partnerId', { message: 'This lead is already waiting with this partner' })
      return
    }
    dispatch(
      outboundReferred({
        tenantId: people.tenantId,
        leadId: v.leadId,
        fromUserId: people.actorId,
        partnerId: v.partnerId,
        notes: v.notes,
        at: communicationNowIso(),
      }),
    )
    notify.success(
      'Lead referred',
      `${scope.leads.nameOfLead(v.leadId)} was sent to ${scope.partnerName(v.partnerId)}. Nothing is emailed.`,
    )
    form.reset()
    onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Refer a lead</DialogTitle>
          <DialogDescription>
            Send a borrower or buyer to one of your active partners. The partner is not contacted in this
            sample.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4" aria-label="Referral">
          <FieldGroup>
            <SelectField
              control={form.control}
              name="leadId"
              label="Lead"
              options={scope.leads.leads.map((l) => ({ value: l.id, label: l.contactName }))}
            />
            <SelectField
              control={form.control}
              name="partnerId"
              label="Partner"
              options={scope.partners
                .filter((p) => p.status === 'ACTIVE')
                .map((p) => ({ value: p.id, label: p.fullName }))}
            />
            <TextareaField control={form.control} name="notes" label="Note (optional)" rows={2} />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <PlusIcon data-icon="inline-start" aria-hidden />
              Refer lead
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// --- Activity ----------------------------------------------------------------------------------------------------------

/** Everything that has happened on the partners' accounts: leads sent, sign-ins, status and access changes, notes and fees paid. */
export function ActivityView({ scope }: { scope: TenantPartners }) {
  const { people } = scope.leads
  const rows = useMemo(() => scope.activity, [scope.activity])
  const table = useTableState({
    rows,
    searchText: (a: PartnerActivity) =>
      `${scope.partnerName(a.partnerId)} ${a.details} ${ACTIVITY_LABEL[a.activityType]}`,
    filterPredicates: {
      type: (a: PartnerActivity, v: string) => a.activityType === v,
      partner: (a: PartnerActivity, v: string) => a.partnerId === v,
    },
    initialFilters: { type: ALL, partner: ALL },
    sortValues: { when: (a: PartnerActivity) => Date.parse(a.occurredAt) },
    initialSort: { columnId: 'when', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const columns: Column<PartnerActivity>[] = [
    {
      id: 'when',
      header: 'When',
      sortable: true,
      className: 'whitespace-nowrap',
      cell: (a) => formatDateTime(a.occurredAt),
    },
    {
      id: 'partner',
      header: 'Partner',
      cell: (a) => <span className="font-medium">{scope.partnerName(a.partnerId)}</span>,
    },
    {
      id: 'type',
      header: 'What',
      cell: (a) => <Badge variant="outline">{ACTIVITY_LABEL[a.activityType]}</Badge>,
    },
    {
      id: 'details',
      header: 'Details',
      hideBelow: 'md',
      className: 'text-muted-foreground',
      cell: (a) => a.details,
    },
    {
      id: 'lead',
      header: 'Lead',
      hideBelow: 'xl',
      cell: (a) =>
        a.leadId ? (
          <Link
            className="text-primary underline-offset-4 hover:underline"
            href={leadHref(people.crm, a.leadId)}
          >
            {scope.leads.nameOfLead(a.leadId)}
          </Link>
        ) : (
          '-'
        ),
    },
    {
      id: 'by',
      header: 'By',
      hideBelow: 'lg',
      className: 'text-muted-foreground',
      cell: (a) => (a.actorUserId ? scope.nameOf(a.actorUserId) : 'The partner or the system'),
    },
  ]
  return (
    <>
      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search activity"
        searchPlaceholder="Search by partner or detail"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="What"
          value={table.filters.type}
          onValueChange={(v) => table.setFilter('type', v)}
          allLabel="Anything"
          options={(Object.keys(ACTIVITY_LABEL) as ActivityType[]).map((t) => ({
            value: t,
            label: ACTIVITY_LABEL[t],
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
        getRowId={(a) => a.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="Partner activity"
        empty={
          <EmptyResults
            icon={HistoryIcon}
            title={rows.length === 0 ? 'No activity yet' : 'No activity matches'}
            description={
              rows.length === 0
                ? 'What happens on a partner’s account appears here.'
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
        noun="events"
        onPageChange={table.setPage}
      />
    </>
  )
}
