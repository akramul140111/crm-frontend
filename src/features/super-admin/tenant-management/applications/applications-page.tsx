'use client'

import {
  CheckCircle2Icon,
  ClipboardListIcon,
  EyeIcon,
  HourglassIcon,
  MessageSquarePlusIcon,
  PlayIcon,
  SearchCheckIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  XCircleIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { type Column, DataTable } from '@/components/admin/data-table'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DATE_RANGE_OPTIONS, inDateRange } from '@/features/super-admin/commercial/shared/date-range'
import { DetailsSection, DetailsSheet } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatMoney } from '@/features/super-admin/commercial/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { formatDate, formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { userName } from '@/features/super-admin/platform-control/shared/lookups'
import { useActingUserId } from '@/features/super-admin/platform-control/shared/use-acting-user'
import {
  NoteDialog,
  RejectDialog,
} from '@/features/super-admin/tenant-management/applications/application-dialogs'
import {
  APPLICATION_ACTIONS,
  approvalCheck,
  summarizeApplications,
} from '@/features/super-admin/tenant-management/applications/applications'
import { tenantCrumbs } from '@/features/super-admin/tenant-management/shared/crumbs'
import {
  ApplicationStatusBadge,
  BUSINESS_TYPE_LABEL,
  applicationStatusOptions,
  resellerName,
} from '@/features/super-admin/tenant-management/shared/labels'
import { planName, tenantFromApplication } from '@/features/super-admin/tenant-management/tenants/tenants'
import type { CrmModule } from '@/lib/crm-module'
import type { TenantApplication } from '@/mocks/tenant-management/types'
import { selectPlans } from '@/redux/commercial/commercial-slice'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  applicationApproved,
  applicationReviewStarted,
  selectApplications,
  selectTenants,
} from '@/redux/tenant-management/tenant-management-slice'

const PAGE_SIZE = 6

type Filters = { status: string; plan: string }
const INITIAL_FILTERS: Filters = { status: ALL, plan: ALL }

/**
 * The tenant applications of one CRM product: who asked to join, for which plan, and what the review decided.
 * Approving an application creates its tenant in this CRM only. Applications of the other CRM are kept apart.
 * Changes only affect this browser tab: no real account is created.
 */
export function ApplicationsPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const actorUserId = useActingUserId()
  const applications = useAppSelector((state) => selectApplications(state, crm))
  const tenants = useAppSelector((state) => selectTenants(state, crm))
  const plans = useAppSelector((state) => selectPlans(state, crm))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [dateRange, setDateRange] = useState<string>(ALL)
  const [toApprove, setToApprove] = useState<TenantApplication | null>(null)
  const [toReject, setToReject] = useState<TenantApplication | null>(null)
  const [noteFor, setNoteFor] = useState<TenantApplication | null>(null)

  const inRange = useMemo(
    () => applications.filter((a) => inDateRange(a.submittedAt, dateRange)),
    [applications, dateRange],
  )
  const summary = useMemo(() => summarizeApplications(applications), [applications])
  const crmLabel = crmOption(crm).label
  const searchText = useMemo(
    () => (a: TenantApplication) =>
      `${a.id} ${a.companyName} ${a.contactName} ${a.contactEmail} ${planName(plans, a.requestedPlanId)} ${a.headquarters.city}`,
    [plans],
  )
  const sortValues = useMemo(
    () => ({
      id: (a: TenantApplication) => a.id,
      company: (a: TenantApplication) => a.companyName,
      applicant: (a: TenantApplication) => a.contactName,
      plan: (a: TenantApplication) => planName(plans, a.requestedPlanId),
      submitted: (a: TenantApplication) => a.submittedAt,
      status: (a: TenantApplication) => a.status,
      reviewer: (a: TenantApplication) => (a.reviewerUserId ? userName(a.reviewerUserId) : ''),
    }),
    [plans],
  )
  const filterPredicates = {
    status: (a: TenantApplication, value: string) => a.status === value,
    plan: (a: TenantApplication, value: string) => a.requestedPlanId === value,
  }
  const table = useTableState({
    rows: inRange,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'submitted', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })
  const { result } = table
  const selected = applications.find((a) => a.id === selectedId) ?? null
  const planOptions = plans.map((p) => ({ value: p.id, label: p.name }))
  const filtered = table.isFiltered || dateRange !== ALL
  const resetAll = () => {
    table.reset()
    setDateRange(ALL)
  }

  const startReview = (application: TenantApplication) => {
    dispatch(
      applicationReviewStarted({
        crm,
        id: application.id,
        reviewerUserId: actorUserId,
        at: new Date().toISOString(),
      }),
    )
    notify.success('Review started', `You are reviewing ${application.companyName}, in this session only.`)
  }

  const approve = (application: TenantApplication) => {
    const check = approvalCheck(application, tenants, plans)
    if (!check.ok) {
      notify.error('Could not approve the application', check.error)
      return
    }
    const at = new Date().toISOString()
    const tenant = tenantFromApplication({
      application,
      plan: check.plan,
      existing: tenants,
      actorUserId,
      at,
    })
    dispatch(applicationApproved({ crm, id: application.id, tenant, byUserId: actorUserId, at }))
    notify.success(
      'Application approved',
      `${application.companyName} was added as tenant ${tenant.id} of the ${crmLabel} in this session only.`,
    )
  }

  const menuFor = (application: TenantApplication): RowAction[] => {
    const can = APPLICATION_ACTIONS[application.status]
    const actions: RowAction[] = [
      { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedId(application.id) },
    ]
    if (can.startReview) {
      actions.push({ label: 'Start review', icon: PlayIcon, onSelect: () => startReview(application) })
    }
    actions.push({
      label: 'Add reviewer note',
      icon: MessageSquarePlusIcon,
      onSelect: () => setNoteFor(application),
    })
    if (can.decide) {
      actions.push(
        {
          label: 'Approve application',
          icon: ThumbsUpIcon,
          separated: true,
          onSelect: () => setToApprove(application),
        },
        {
          label: 'Reject application',
          icon: ThumbsDownIcon,
          destructive: true,
          onSelect: () => setToReject(application),
        },
      )
    }
    return actions
  }

  const columns: Column<TenantApplication>[] = [
    {
      id: 'company',
      header: 'Application',
      sortable: true,
      className: 'whitespace-normal',
      cell: (a) => (
        <div className="flex min-w-0 flex-col">
          <button
            type="button"
            className="text-primary text-left underline-offset-4 hover:underline"
            onClick={() => setSelectedId(a.id)}
          >
            {a.companyName}
          </button>
          <span className="text-muted-foreground font-mono text-xs">{a.id}</span>
        </div>
      ),
    },
    {
      id: 'applicant',
      header: 'Applicant',
      sortable: true,
      hideBelow: 'md',
      className: 'whitespace-normal',
      cell: (a) => (
        <div className="flex min-w-0 flex-col">
          <span>{a.contactName}</span>
          <span className="text-muted-foreground text-xs break-all">{a.contactEmail}</span>
        </div>
      ),
    },
    {
      id: 'plan',
      header: 'Requested plan',
      sortable: true,
      hideBelow: 'sm',
      cell: (a) => planName(plans, a.requestedPlanId),
    },
    {
      id: 'submitted',
      header: 'Submitted',
      sortable: true,
      hideBelow: 'lg',
      cell: (a) => formatDate(a.submittedAt),
    },
    {
      id: 'status',
      header: 'Status',
      sortable: true,
      cell: (a) => <ApplicationStatusBadge status={a.status} />,
    },
    {
      id: 'reviewer',
      header: 'Reviewer',
      sortable: true,
      hideBelow: 'xl',
      cell: (a) => (a.reviewerUserId ? userName(a.reviewerUserId) : '–'),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (a) => <RowActionsMenu label={a.companyName} actions={menuFor(a)} />,
    },
  ]

  const approvePlan = toApprove ? plans.find((p) => p.id === toApprove.requestedPlanId) : undefined
  const selectedPlan = selected ? plans.find((p) => p.id === selected.requestedPlanId) : undefined
  const createdTenant = selected?.tenantId ? tenants.find((t) => t.id === selected.tenantId) : undefined

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Tenant Applications"
        description={`Requests to become a tenant of the ${crmLabel}, waiting for review or already decided. Approving one adds the tenant to this CRM only. Applications of the other CRM are kept apart.`}
        crumbs={tenantCrumbs(crm, 'Tenant Applications')}
        badge={<CrmBadge crm={crm} />}
      />

      <StatGrid className="xl:grid-cols-5">
        <StatCard
          label="Total applications"
          value={summary.total}
          hint="Every status"
          icon={ClipboardListIcon}
        />
        <StatCard
          label="Pending applications"
          value={summary.pending}
          hint="Not picked up yet"
          icon={HourglassIcon}
        />
        <StatCard
          label="Under review applications"
          value={summary.underReview}
          hint="A reviewer has them"
          icon={SearchCheckIcon}
        />
        <StatCard
          label="Approved applications"
          value={summary.approved}
          hint="Became tenants"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Rejected applications"
          value={summary.rejected}
          hint="Did not become tenants"
          icon={XCircleIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Applications</CardTitle>
          <CardDescription>Choose an application to read it and decide.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FilterBar
            search={table.search}
            onSearchChange={table.setSearch}
            searchLabel="Search applications"
            searchPlaceholder="Search by company, applicant, email or application ID"
            canReset={filtered}
            onReset={resetAll}
          >
            <FilterSelect
              label="Application status"
              value={table.filters.status}
              onValueChange={(v) => table.setFilter('status', v)}
              allLabel="All statuses"
              options={applicationStatusOptions}
            />
            <FilterSelect
              label="Requested plan"
              value={table.filters.plan}
              onValueChange={(v) => table.setFilter('plan', v)}
              allLabel="All plans"
              options={planOptions}
            />
            <FilterSelect
              label="Submitted"
              value={dateRange}
              onValueChange={setDateRange}
              allLabel="Any date"
              options={DATE_RANGE_OPTIONS}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(a) => a.id}
            sort={table.sort}
            onSort={table.toggleSort}
            caption={`Tenant applications of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={ClipboardListIcon}
                title="No applications match"
                description="Nothing matches the search and filters. Try fewer filters."
                onReset={filtered ? resetAll : undefined}
              />
            }
          />
          <TablePagination
            page={result.page}
            pageCount={result.pageCount}
            total={result.total}
            from={result.from}
            to={result.to}
            noun="applications"
            onPageChange={table.setPage}
          />
        </CardContent>
      </Card>

      <DetailsSheet
        open={selected !== null}
        onOpenChange={(open) => !open && setSelectedId(null)}
        title={
          selected && (
            <>
              <span>{selected.companyName}</span>
              <ApplicationStatusBadge status={selected.status} />
            </>
          )
        }
        description={
          selected ? `Application ${selected.id}, submitted ${formatDate(selected.submittedAt)}.` : ''
        }
        footer={
          selected && (
            <>
              <Button variant="outline" onClick={() => setNoteFor(selected)}>
                <MessageSquarePlusIcon data-icon="inline-start" aria-hidden />
                Add note
              </Button>
              {APPLICATION_ACTIONS[selected.status].startReview && (
                <Button variant="outline" onClick={() => startReview(selected)}>
                  <PlayIcon data-icon="inline-start" aria-hidden />
                  Start review
                </Button>
              )}
              {APPLICATION_ACTIONS[selected.status].decide && (
                <>
                  <Button variant="outline" onClick={() => setToReject(selected)}>
                    <ThumbsDownIcon data-icon="inline-start" aria-hidden />
                    Reject
                  </Button>
                  <Button onClick={() => setToApprove(selected)}>
                    <ThumbsUpIcon data-icon="inline-start" aria-hidden />
                    Approve
                  </Button>
                </>
              )}
            </>
          )
        }
      >
        {selected && (
          <>
            <DetailList
              items={[
                { label: 'Application ID', value: <span className="font-mono text-xs">{selected.id}</span> },
                { label: 'CRM product', value: <CrmBadge crm={crm} /> },
                { label: 'Company', value: selected.companyName },
                { label: 'Business type', value: BUSINESS_TYPE_LABEL[selected.businessType] },
                {
                  label: 'Headquarters',
                  value: selected.headquarters.city
                    ? `${selected.headquarters.city}, ${selected.headquarters.state}`
                    : '–',
                },
                { label: 'Expected users', value: String(selected.expectedUsers) },
                {
                  label: 'Requested plan',
                  value: selectedPlan
                    ? `${selectedPlan.name} (${formatMoney(selectedPlan.priceMonthly, selectedPlan.currency)} per month)`
                    : selected.requestedPlanId,
                },
                {
                  label: 'Referred by',
                  value: selected.referredByResellerId
                    ? resellerName(selected.referredByResellerId)
                    : 'Nobody, applied directly',
                },
                { label: 'Submitted', value: formatDateTime(selected.submittedAt) },
              ]}
            />
            <DetailsSection title="Contact">
              <DetailList
                items={[
                  { label: 'Contact person', value: selected.contactName },
                  { label: 'Email', value: selected.contactEmail },
                  { label: 'Phone', value: selected.contactPhone || '–' },
                ]}
              />
            </DetailsSection>
            <DetailsSection title="Message from the applicant">
              <p className="text-sm">{selected.message || 'The applicant left no message.'}</p>
            </DetailsSection>
            <DetailsSection title="Review">
              <DetailList
                items={[
                  { label: 'Status', value: <ApplicationStatusBadge status={selected.status} /> },
                  {
                    label: 'Reviewer',
                    value: selected.reviewerUserId ? userName(selected.reviewerUserId) : 'Not assigned yet',
                  },
                  ...(selected.decidedAt
                    ? [
                        { label: 'Decided', value: formatDateTime(selected.decidedAt) },
                        { label: 'Decided by', value: userName(selected.decidedByUserId) },
                      ]
                    : []),
                  ...(selected.rejectionReason
                    ? [{ label: 'Reason for rejection', value: selected.rejectionReason }]
                    : []),
                  ...(selected.tenantId
                    ? [
                        {
                          label: 'Tenant created',
                          value: createdTenant ? (
                            <span>
                              {createdTenant.name}{' '}
                              <span className="text-muted-foreground font-mono text-xs">
                                {createdTenant.id}
                              </span>
                            </span>
                          ) : (
                            selected.tenantId
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </DetailsSection>
            <DetailsSection title={`Reviewer notes (${selected.notes.length})`}>
              {selected.notes.length === 0 ? (
                <p className="text-muted-foreground text-sm">No notes yet.</p>
              ) : (
                <ul className="flex flex-col divide-y text-sm">
                  {selected.notes.map((note) => (
                    <li key={note.id} className="flex flex-col gap-1 py-2">
                      <span>{note.text}</span>
                      <span className="text-muted-foreground text-xs">
                        {userName(note.byUserId)} · {formatDateTime(note.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </DetailsSection>
          </>
        )}
      </DetailsSheet>

      <ConfirmDialog
        open={toApprove !== null}
        onOpenChange={(open) => !open && setToApprove(null)}
        title="Approve this application?"
        description={
          <>
            {toApprove?.companyName} will be added as a tenant of the {crmLabel} on the{' '}
            {approvePlan?.name ?? 'requested'} plan, as a {approvePlan?.trialDays ?? 0}-day trial. It will not
            appear in the other CRM. A decision cannot be changed. Changes stay in this browser tab.
          </>
        }
        confirmLabel="Approve application"
        onConfirm={() => toApprove && approve(toApprove)}
      />
      <RejectDialog
        crm={crm}
        application={toReject}
        open={toReject !== null}
        onOpenChange={(open) => !open && setToReject(null)}
      />
      <NoteDialog
        crm={crm}
        application={noteFor}
        open={noteFor !== null}
        onOpenChange={(open) => !open && setNoteFor(null)}
      />
    </div>
  )
}
