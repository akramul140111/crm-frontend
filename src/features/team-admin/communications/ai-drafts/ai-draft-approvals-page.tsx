'use client'

import {
  BanIcon,
  BotMessageSquareIcon,
  CheckCircle2Icon,
  ClockIcon,
  EyeIcon,
  MailIcon,
  MessageSquareTextIcon,
  PhoneIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { formatAgo } from '@/features/super-admin/platform-control/shared/format'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { communicationsCrumbs } from '@/features/team-admin/communications/communication-scope'
import {
  CHANNEL_LABEL,
  buildDraftRows,
  draftPolicy,
  type DraftRow,
} from '@/features/team-admin/communications/ai-drafts/draft-data'
import { draftHref } from '@/features/team-admin/communications/ai-drafts/draft-href'
import { DraftStatusBadge, STATUS_LABEL } from '@/features/team-admin/communications/ai-drafts/draft-status'
import { flagLabel } from '@/features/team-admin/communications/ai-drafts/guardrails'
import { useTenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { useAppSelector } from '@/redux/hooks'
import { selectOrganization } from '@/redux/team-admin/organization-slice'
import {
  isDraftOpen,
  selectDrafts,
  type DraftChannel,
  type DraftStatus,
} from '@/redux/team-admin/ai-drafts-slice'

const PAGE_SIZE = 8
const CHANNEL_ICON = { SMS: MessageSquareTextIcon, EMAIL: MailIcon, VOICEMAIL_SCRIPT: PhoneIcon } as const

type Filters = { status: string; channel: string; agent: string }
const INITIAL_FILTERS: Filters = { status: ALL, channel: ALL, agent: ALL }

const previewOf = (text: string) => {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > 90 ? `${clean.slice(0, 87)}...` : clean
}

/**
 * The AI-written texts, emails and voicemail scripts of the organization in this CRM, with the ones waiting for a person
 * first. A draft is checked against the safety guardrails; one that trips a check is blocked and can only be rewritten or
 * rejected. Approving records the decision: nothing is sent, the agent sends an approved draft.
 */
export function AiDraftApprovalsPage() {
  const scope = useTenantLeads()
  const drafts = useAppSelector(selectDrafts)
  const organization = useAppSelector(selectOrganization)
  const people = scope?.people
  const rows = useMemo(
    () => (people && scope ? buildDraftRows(drafts, people.tenantId, scope.allLeads, people.users) : []),
    [drafts, people, scope],
  )
  const router = useRouter()

  const table = useTableState({
    rows,
    searchText: (r) => `${r.contactName} ${r.draft.body} ${r.agentName} ${CHANNEL_LABEL[r.draft.channel]}`,
    filterPredicates: {
      status: (r: DraftRow, v: string) => r.draft.reviewStatus === v,
      channel: (r: DraftRow, v: string) => r.draft.channel === v,
      agent: (r: DraftRow, v: string) => r.draft.draftedForUserId === v,
    },
    initialFilters: INITIAL_FILTERS,
    sortValues: {
      written: (r: DraftRow) => Date.parse(r.draft.createdAt),
      contact: (r: DraftRow) => r.contactName,
    },
    initialSort: null,
    pageSize: PAGE_SIZE,
  })

  if (!people || !scope) return <ComingSoonSkeleton />
  const policy = draftPolicy(people.tenantId, organization.preferences[people.tenantId])
  const count = (status: DraftStatus) => rows.filter((r) => r.draft.reviewStatus === status).length
  const decided = count('APPROVED') + count('EDITED_AND_APPROVED')
  // Drafts waiting for a person come first, newest first within each group.
  const ordered = [...table.filteredRows].sort(
    (a, b) =>
      Number(isDraftOpen(b.draft.reviewStatus)) - Number(isDraftOpen(a.draft.reviewStatus)) ||
      Date.parse(b.draft.createdAt) - Date.parse(a.draft.createdAt),
  )
  const start = (table.result.page - 1) * PAGE_SIZE
  const pageRows = table.sort ? table.result.rows : ordered.slice(start, start + PAGE_SIZE)
  const canApprove = people.can('ai_draft:approve')
  const agents = [...new Set(rows.map((r) => r.draft.draftedForUserId))].map((id) => ({
    value: id,
    label: rows.find((r) => r.draft.draftedForUserId === id)?.agentName ?? id,
  }))

  const columns: Column<DraftRow>[] = [
    {
      id: 'contact',
      header: 'Contact',
      sortable: true,
      cell: (r) => (
        <Link href={draftHref(people.crm, r.draft.id)} className="flex min-w-0 flex-col text-left">
          <span className="text-primary font-medium underline-offset-4 hover:underline">{r.contactName}</span>
          <span className="text-muted-foreground text-xs">For {r.agentName}</span>
        </Link>
      ),
    },
    {
      id: 'channel',
      header: 'Type',
      hideBelow: 'md',
      cell: (r) => {
        const Icon = CHANNEL_ICON[r.draft.channel]
        return (
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Icon className="text-muted-foreground size-4" aria-hidden />
            {CHANNEL_LABEL[r.draft.channel]}
          </span>
        )
      },
    },
    {
      id: 'draft',
      header: 'Draft',
      cell: (r) => (
        <span className="text-muted-foreground line-clamp-2 max-w-md text-sm">{previewOf(r.draft.body)}</span>
      ),
    },
    { id: 'status', header: 'Status', cell: (r) => <DraftStatusBadge status={r.draft.reviewStatus} /> },
    {
      id: 'checks',
      header: 'Checks',
      hideBelow: 'lg',
      cell: (r) =>
        r.draft.guardrailFlags.length === 0 ? (
          <span className="text-muted-foreground flex items-center gap-1.5 text-sm">
            <ShieldCheckIcon className="text-success size-4" aria-hidden />
            Clear
          </span>
        ) : (
          <span className="flex flex-wrap gap-1">
            {r.draft.guardrailFlags.map((f) => (
              <StatusBadge key={f} tone="danger">
                {flagLabel(f)}
              </StatusBadge>
            ))}
          </span>
        ),
    },
    {
      id: 'written',
      header: 'Written',
      sortable: true,
      hideBelow: '2xl',
      className: 'text-muted-foreground whitespace-nowrap',
      cell: (r) => formatAgo(r.draft.createdAt),
    },
    {
      id: 'decision',
      header: 'Decided by',
      hideBelow: '2xl',
      className: 'text-muted-foreground',
      cell: (r) =>
        r.reviewerName && r.draft.reviewedAt
          ? `${r.reviewerName}, ${formatAgo(r.draft.reviewedAt)}`
          : 'Nobody yet',
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (r) => (
        <RowActionsMenu
          label={`${r.contactName} draft`}
          actions={[
            {
              label: isDraftOpen(r.draft.reviewStatus) && canApprove ? 'Review draft' : 'View draft',
              icon: EyeIcon,
              onSelect: () => router.push(draftHref(people.crm, r.draft.id)),
            },
          ]}
        />
      ),
    },
  ]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="AI Draft Approvals"
        description={`The texts, emails and voicemail scripts the AI wrote for ${people.tenantName}'s ${crmOption(people.crm).label} team. Nothing the AI writes goes out until a person has approved it.`}
        crumbs={communicationsCrumbs(people.crm, 'AI Draft Approvals')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
      />

      {!policy.drafting && (
        <Alert>
          <BotMessageSquareIcon aria-hidden />
          <AlertTitle>AI drafting is switched off</AlertTitle>
          <AlertDescription>
            No new drafts are written for your organization. Drafts already here can still be decided.
          </AlertDescription>
        </Alert>
      )}

      <StatGrid>
        <StatCard
          label="Waiting for review"
          value={count('PENDING_REVIEW')}
          hint="Needs a person to decide"
          icon={ClockIcon}
          valueClassName={count('PENDING_REVIEW') > 0 ? 'text-warning' : undefined}
        />
        <StatCard
          label="Blocked by a guardrail"
          value={count('BLOCKED_GUARDRAIL')}
          hint="Broke a safety rule"
          icon={ShieldAlertIcon}
          valueClassName={count('BLOCKED_GUARDRAIL') > 0 ? 'text-destructive' : undefined}
        />
        <StatCard
          label="Approved"
          value={decided}
          hint={`${count('EDITED_AND_APPROVED')} rewritten by a person`}
          icon={CheckCircle2Icon}
        />
        <StatCard label="Rejected" value={count('REJECTED')} hint="Will not be sent" icon={BanIcon} />
      </StatGrid>

      <section
        aria-labelledby="review-rules"
        className="bg-muted/40 flex flex-col gap-2 rounded-xl border p-4"
      >
        <h2 id="review-rules" className="text-sm font-semibold">
          Your organization&apos;s review rules
        </h2>
        <ul className="flex flex-wrap gap-2" aria-label="Review rules">
          {(Object.keys(policy.review) as DraftChannel[]).map((channel) => (
            <li key={channel}>
              <StatusBadge tone={policy.review[channel] ? 'success' : 'neutral'}>
                {CHANNEL_LABEL[channel]}:{' '}
                {policy.review[channel] ? 'a person must approve' : 'no review needed'}
              </StatusBadge>
            </li>
          ))}
          <li>
            <StatusBadge tone={policy.nurtureBot ? 'info' : 'neutral'}>
              Nurture bot: {policy.nurtureBot ? 'on' : 'off'}
            </StatusBadge>
          </li>
        </ul>
        <p className="text-muted-foreground text-xs">
          Every draft is checked for rate quotes, pressure, guarantees, underwriting decisions and legal
          advice. A draft that fails is blocked until a person rewrites it.
        </p>
      </section>

      <FilterBar
        search={table.search}
        onSearchChange={table.setSearch}
        searchLabel="Search drafts"
        searchPlaceholder="Search by contact, agent or text"
        canReset={table.isFiltered}
        onReset={table.reset}
      >
        <FilterSelect
          label="Status"
          value={table.filters.status}
          onValueChange={(v) => table.setFilter('status', v)}
          allLabel="All statuses"
          options={(Object.keys(STATUS_LABEL) as DraftStatus[]).map((s) => ({
            value: s,
            label: STATUS_LABEL[s],
          }))}
        />
        <FilterSelect
          label="Type"
          value={table.filters.channel}
          onValueChange={(v) => table.setFilter('channel', v)}
          allLabel="All types"
          options={(Object.keys(CHANNEL_LABEL) as DraftChannel[]).map((c) => ({
            value: c,
            label: CHANNEL_LABEL[c],
          }))}
        />
        <FilterSelect
          label="Written for"
          value={table.filters.agent}
          onValueChange={(v) => table.setFilter('agent', v)}
          allLabel="Any agent"
          options={agents}
        />
      </FilterBar>

      <DataTable
        rows={pageRows}
        columns={columns}
        getRowId={(r) => r.draft.id}
        sort={table.sort}
        onSort={table.toggleSort}
        caption="AI drafts"
        empty={
          <EmptyResults
            icon={BotMessageSquareIcon}
            title={rows.length === 0 ? 'No AI drafts yet' : 'No drafts match'}
            description={
              rows.length === 0
                ? 'Drafts the AI writes for your team appear here for approval.'
                : 'Nothing matches the search and filters.'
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
        noun="drafts"
        onPageChange={table.setPage}
      />
    </div>
  )
}
