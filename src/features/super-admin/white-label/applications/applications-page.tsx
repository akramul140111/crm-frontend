'use client'

import {
  CheckCircle2Icon,
  ClipboardCheckIcon,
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
  ApplicationStatusBadge,
  applicationStatusOptions,
} from '@/features/super-admin/tenant-management/shared/labels'
import { NoteDialog, RejectDialog } from '@/features/super-admin/white-label/applications/application-dialogs'
import {
  APPLICATION_ACTIONS,
  approval,
  summarizeApplications,
} from '@/features/super-admin/white-label/applications/applications'
import { whiteLabelCrumbs } from '@/features/super-admin/white-label/shared/crumbs'
import { planName } from '@/features/super-admin/white-label/shared/records'
import type { CrmModule } from '@/lib/crm-module'
import type { PartnerApplication } from '@/mocks/white-label/types'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  applicationApproved,
  applicationReviewStarted,
  selectPartnerApplications,
  selectPartnerPlans,
  selectPartners,
} from '@/redux/white-label/white-label-slice'

const PAGE_SIZE = 6

type Filters = { status: string; plan: string }
const INITIAL_FILTERS: Filters = { status: ALL, plan: ALL }

/**
 * The white-label partner applications of one CRM product: who asked to become a partner, for which plan, and
 * what the review decided. Approving one creates its partner, and the partner's default package, in this CRM only.
 * Applications of the other CRM are kept apart. Changes only affect this browser tab.
 */
export function PartnerApplicationsPage({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const actorUserId = useActingUserId()
  const applications = useAppSelector((state) => selectPartnerApplications(state, crm))
  const partners = useAppSelector((state) => selectPartners(state, crm))
  const plans = useAppSelector((state) => selectPartnerPlans(state, crm))
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [dateRange, setDateRange] = useState<string>(ALL)
  const [toApprove, setToApprove] = useState<PartnerApplication | null>(null)
  const [toReject, setToReject] = useState<PartnerApplication | null>(null)
  const [noteFor, setNoteFor] = useState<PartnerApplication | null>(null)

  const inRange = useMemo(
    () => applications.filter((a) => inDateRange(a.submittedAt, dateRange)),
    [applications, dateRange],
  )
  const summary = useMemo(() => summarizeApplications(applications), [applications])
  const crmLabel = crmOption(crm).label
  const searchText = useMemo(
    () => (a: PartnerApplication) =>
      `${a.id} ${a.companyName} ${a.applicantName} ${a.email} ${a.phone} ${planName(plans, a.requestedPlanId)}`,
    [plans],
  )
  const sortValues = useMemo(
    () => ({
      company: (a: PartnerApplication) => a.companyName,
      applicant: (a: PartnerApplication) => a.applicantName,
      plan: (a: PartnerApplication) => planName(plans, a.requestedPlanId),
      submitted: (a: PartnerApplication) => a.submittedAt,
      status: (a: PartnerApplication) => a.status,
      reviewer: (a: PartnerApplication) => (a.reviewerUserId ? userName(a.reviewerUserId) : ''),
    }),
    [plans],
  )
  const filterPredicates = {
    status: (a: PartnerApplication, value: string) => a.status === value,
    plan: (a: PartnerApplication, value: string) => a.requestedPlanId === value,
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
  const planOptions = plans.filter((p) => p.resellerId === null).map((p) => ({ value: p.id, label: p.name }))
  const filtered = table.isFiltered || dateRange !== ALL
  const resetAll = () => {
    table.reset()
    setDateRange(ALL)
  }

  const startReview = (application: PartnerApplication) => {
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

  const approve = (application: PartnerApplication) => {
    const at = new Date().toISOString()
    const result = approval({ application, partners, plans, actorUserId, at })
    if (!result.ok) {
      notify.error('Could not approve the application', result.error)
      return
    }
    dispatch(
      applicationApproved({
        crm,
        id: application.id,
        partner: result.partner,
        plan: result.plan,
        byUserId: actorUserId,
        at,
      }),
    )
    notify.success(
      'Application approved',
      `${application.companyName} was added as pending partner ${result.partner.id} of the ${crmLabel} in this session only.`,
    )
  }

  const menuFor = (application: PartnerApplication): RowAction[] => {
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

  const columns: Column<PartnerApplication>[] = [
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
          <span>{a.applicantName}</span>
          <span className="text-muted-foreground text-xs break-all">{a.email}</span>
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

  const approveTier = toApprove ? plans.find((p) => p.id === toApprove.requestedPlanId) : undefined
  const selectedTier = selected ? plans.find((p) => p.id === selected.requestedPlanId) : undefined
  const createdPartner = selected?.partnerId ? partners.find((p) => p.id === selected.partnerId) : undefined

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="White Label Partner Applications"
        description={`Requests to become a white-label partner of the ${crmLabel}, waiting for review or already decided. Approving one adds the partner to this CRM only. Applications of the other CRM are kept apart.`}
        crumbs={whiteLabelCrumbs(crm, 'White Label Partner Applications')}
        badge={<CrmBadge crm={crm} />}
      />

      <StatGrid className="xl:grid-cols-5">
        <StatCard
          label="Total applications"
          value={summary.total}
          hint="Every status"
          icon={ClipboardCheckIcon}
        />
        <StatCard
          label="Pending applications"
          value={summary.pending}
          hint="Not picked up yet"
          icon={HourglassIcon}
        />
        <StatCard
          label="Under review"
          value={summary.underReview}
          hint="A reviewer has them"
          icon={SearchCheckIcon}
        />
        <StatCard
          label="Approved applications"
          value={summary.approved}
          hint="Became partners"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Rejected applications"
          value={summary.rejected}
          hint="Did not become partners"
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
            caption={`White-label partner applications of the ${crmLabel}`}
            empty={
              <EmptyResults
                icon={ClipboardCheckIcon}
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
                { label: 'Expected sub-tenants', value: String(selected.expectedSubTenants) },
                {
                  label: 'Requested plan',
                  value: selectedTier
                    ? `${selectedTier.name} (${formatMoney(selectedTier.priceMonthly, selectedTier.currency)} per month)`
                    : selected.requestedPlanId,
                },
                { label: 'Submitted', value: formatDateTime(selected.submittedAt) },
              ]}
            />
            <DetailsSection title="Contact">
              <DetailList
                items={[
                  { label: 'Applicant', value: selected.applicantName },
                  { label: 'Email', value: selected.email },
                  { label: 'Phone', value: selected.phone || '–' },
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
                  ...(selected.partnerId
                    ? [
                        {
                          label: 'Partner created',
                          value: createdPartner ? (
                            <span>
                              {createdPartner.name}{' '}
                              <span className="text-muted-foreground font-mono text-xs">
                                {createdPartner.id}
                              </span>
                            </span>
                          ) : (
                            selected.partnerId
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
            {toApprove?.companyName} will be added as a pending partner of the {crmLabel}, with a default
            package copied from the {approveTier?.name ?? 'requested'} plan. It will not appear in the other
            CRM. A decision cannot be changed. Changes stay in this browser tab.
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
