'use client'

import { trendProps } from '@/lib/trend'
import { communicationNow } from '@/redux/communication/clock'
import {
  ArrowRightLeftIcon,
  ContactRoundIcon,
  CopyCheckIcon,
  EyeIcon,
  FlameIcon,
  LayoutGridIcon,
  ListIcon,
  PlusIcon,
  ShieldAlertIcon,
  TagsIcon,
  TimerIcon,
  UploadIcon,
  UserCheckIcon,
  XIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { ExportButton } from '@/components/admin/export-button'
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
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import {
  AddLeadDialog,
  AssignLeadsDialog,
  ImportLeadsDialog,
  MoveStageDialog,
  TagLeadsDialog,
} from '@/features/team-admin/leads-crm/leads/lead-dialogs'
import { useLeadMove } from '@/features/team-admin/leads-crm/leads/use-lead-move'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import { LeadsKanban } from '@/features/team-admin/leads-crm/leads/leads-kanban'
import { LeadStatusBadge, TagPill, TemperatureBadge } from '@/features/team-admin/leads-crm/leads/leads-ui'
import {
  DataQualityList,
  DuplicatesList,
  StuckWorklist,
} from '@/features/team-admin/leads-crm/leads/leads-worklists'
import {
  OPEN_LEAD_STATUSES,
  VERTICAL,
  pipelinesFor,
  STATUS_LABEL,
  TEMPERATURE_LABEL,
  intentLabel,
} from '@/features/team-admin/leads-crm/leads-data'
import { LEAD_STATUSES, TEMPERATURES, type LeadRecord } from '@/features/team-admin/leads-crm/types'
import { NO_RECORDS, recordsText } from '@/features/team-admin/leads-crm/records/lead-records'
import { RecordsCell } from '@/features/team-admin/leads-crm/records/records-ui'
import { useLeadRecordsIndex } from '@/features/team-admin/leads-crm/records/use-records'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import { peopleCrumbs } from '@/features/team-admin/people/use-tenant-people'
import { usd } from '@/features/team-admin/people/users/format'
import { humanize } from '@/features/super-admin/platform-control/shared/format'

const PAGE_SIZE = 10
const UNASSIGNED = 'unassigned'

type Filters = {
  status: string
  temperature: string
  owner: string
  source: string
  tag: string
  pipeline: string
}
const INITIAL_FILTERS: Filters = {
  status: ALL,
  temperature: ALL,
  owner: ALL,
  source: ALL,
  tag: ALL,
  pipeline: ALL,
}

type View = 'list' | 'kanban'

/** The crumbs of a Leads & CRM page: Team Admin, the section, and the page. */
export const leadsCrumbs = (scope: TenantLeads, page: string) =>
  peopleCrumbs(scope.people.crm, page).map((c) =>
    c.label === 'Users & Teams' ? { label: 'Leads & CRM' } : c,
  )

/** Every lead of the account for the CRM: tracking, assignment, tags, duplicates, data quality, import and export. */
export function LeadsPage() {
  const scope = useTenantLeads()
  if (!scope) return <ComingSoonSkeleton />
  return <LeadsView scope={scope} />
}

type Dialogs =
  { kind: 'assign' | 'tag' | 'move'; ids: string[] } | { kind: 'add' } | { kind: 'import' } | null

function LeadsView({ scope }: { scope: TenantLeads }) {
  const recordsOf = useLeadRecordsIndex(scope)
  const { people, leads } = scope
  const crmLabel = crmOption(people.crm).label
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [dialog, setDialog] = useState<Dialogs>(null)
  const [view, setView] = useState<View>('list')
  const router = useRouter()
  const openLead = (lead: LeadRecord) => router.push(leadHref(people.crm, lead.id))
  // A forward move that is not allowed yet opens a dialog listing what is missing.
  const { moveLead, openGate, gateDialog } = useLeadMove(scope)

  const ownerName = (id: string | null) => {
    const user = people.users.find((u) => u.id === id)
    return user ? fullName(user) : 'Unassigned'
  }
  const sourceName = (id: string) => scope.sources.find((s) => s.id === id)?.name ?? 'Unknown source'
  const tagsOf = useMemo(() => {
    const byLead = new Map<string, string[]>()
    for (const a of scope.tagAssignments) byLead.set(a.leadId, [...(byLead.get(a.leadId) ?? []), a.tagId])
    return byLead
  }, [scope.tagAssignments])

  const filterPredicates = useMemo(
    () => ({
      status: (l: LeadRecord, v: string) => l.status === v,
      temperature: (l: LeadRecord, v: string) => l.temperature === v,
      owner: (l: LeadRecord, v: string) =>
        v === UNASSIGNED ? l.primaryAgentUserId === null : l.primaryAgentUserId === v,
      source: (l: LeadRecord, v: string) => l.sourceId === v,
      tag: (l: LeadRecord, v: string) => (tagsOf.get(l.id) ?? []).includes(v),
      pipeline: (l: LeadRecord, v: string) => l.pipelineId === v,
    }),
    [tagsOf],
  )
  const sortValues = useMemo(
    () => ({
      name: (l: LeadRecord) => l.contactName,
      value: (l: LeadRecord) => l.estimatedValue ?? 0,
      priority: (l: LeadRecord) => l.priorityScore,
      days: (l: LeadRecord) => l.daysInStage,
      records: (l: LeadRecord) => recordsOf.get(l.id)?.total ?? 0,
      created: (l: LeadRecord) => Date.parse(l.createdAt),
    }),
    [recordsOf],
  )
  const table = useTableState({
    rows: leads,
    searchText: (l) =>
      `${l.contactName} ${l.email ?? ''} ${l.phone ?? ''} ${ownerName(l.primaryAgentUserId)} ${sourceName(l.sourceId)} ${scope.stages.pipelineName(l.pipelineId)}`,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'priority', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })

  const pipelines = useMemo(
    () => pipelinesFor(people.tenantId, VERTICAL[people.crm], leads),
    [people.tenantId, people.crm, leads],
  )
  // The board shows one pipeline, so it starts on the one with the most leads.
  const defaultPipelineId = useMemo(
    () =>
      [...pipelines].sort(
        (a, b) =>
          leads.filter((l) => l.pipelineId === b.id).length -
          leads.filter((l) => l.pipelineId === a.id).length,
      )[0]?.id ?? ALL,
    [pipelines, leads],
  )
  const boardPipelineId = table.filters.pipeline === ALL ? defaultPipelineId : table.filters.pipeline
  const chooseView = (next: View) => {
    setView(next)
    // A board needs one pipeline; the list can show them all.
    if (next === 'kanban' && table.filters.pipeline === ALL && defaultPipelineId !== ALL) {
      table.setFilter('pipeline', defaultPipelineId)
    }
  }

  const open = leads.filter((l) => OPEN_LEAD_STATUSES.has(l.status))
  const hot = open.filter((l) => l.temperature === 'HOT').length
  const stuck = leads.filter((l) => l.isStuck && OPEN_LEAD_STATUSES.has(l.status)).length
  const toReview = scope.duplicates.filter((d) => d.status === 'PENDING_REVIEW').length
  const openFlags = scope.flags.filter((f) => f.status === 'OPEN').length

  const chosen = table.filteredRows.filter((l) => selected.has(l.id))
  const chosenIds = chosen.map((l) => l.id)
  const allChosen = table.filteredRows.length > 0 && chosen.length === table.filteredRows.length
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const toggleAll = () => setSelected(allChosen ? new Set() : new Set(table.filteredRows.map((l) => l.id)))

  const canAssign = people.can('lead:assign')
  const canUpdate = people.can('lead:update')
  const canCreate = people.can('lead:create')

  const columns: Column<LeadRecord>[] = [
    {
      id: 'select',
      header: 'Select',
      className: 'w-10',
      headerCell: (
        <Checkbox
          aria-label="Select all leads"
          checked={allChosen}
          indeterminate={chosen.length > 0 && !allChosen}
          onCheckedChange={toggleAll}
        />
      ),
      cell: (l) => (
        <Checkbox
          aria-label={`Select ${l.contactName}`}
          checked={selected.has(l.id)}
          onCheckedChange={() => toggle(l.id)}
        />
      ),
    },
    {
      id: 'name',
      header: 'Lead',
      sortable: true,
      cell: (l) => (
        <Link href={leadHref(people.crm, l.id)} className="flex min-w-0 flex-col text-left">
          <span className="text-primary font-medium underline-offset-4 hover:underline">{l.contactName}</span>
          <span className="text-muted-foreground truncate text-xs">
            {humanize(l.leadType)} · {intentLabel(l.intent)}
          </span>
        </Link>
      ),
    },
    {
      id: 'stage',
      header: 'Stage',
      hideBelow: 'md',
      cell: (l) => (
        <span className="flex flex-col">
          {scope.stages.stageName(l.stageId)}
          <span className="text-muted-foreground text-xs">{scope.stages.pipelineName(l.pipelineId)}</span>
        </span>
      ),
    },
    { id: 'status', header: 'Status', cell: (l) => <LeadStatusBadge status={l.status} /> },
    {
      id: 'temp',
      header: 'Interest',
      hideBelow: 'lg',
      cell: (l) => <TemperatureBadge temperature={l.temperature} />,
    },
    {
      id: 'owner',
      header: 'Primary agent',
      hideBelow: 'lg',
      cell: (l) =>
        l.primaryAgentUserId ? (
          ownerName(l.primaryAgentUserId)
        ) : (
          <span className="text-warning">Unassigned</span>
        ),
    },
    { id: 'source', header: 'Source', hideBelow: '2xl', cell: (l) => sourceName(l.sourceId) },
    {
      id: 'value',
      header: 'Value',
      sortable: true,
      className: 'tabular-nums',
      cell: (l) => (l.estimatedValue == null ? '—' : usd(l.estimatedValue)),
    },
    {
      id: 'records',
      header: 'Records',
      sortable: true,
      hideBelow: 'lg',
      cell: (l) => <RecordsCell leadId={l.id} records={recordsOf.get(l.id)} crm={people.crm} />,
    },
    {
      id: 'days',
      header: 'In stage',
      sortable: true,
      hideBelow: 'xl',
      className: 'whitespace-nowrap tabular-nums',
      cell: (l) => (
        <span className="flex items-center gap-2">
          {l.daysInStage}d {l.isStuck && <StatusBadge tone="warning">Stuck</StatusBadge>}
        </span>
      ),
    },
    {
      id: 'tags',
      header: 'Tags',
      hideBelow: '2xl',
      cell: (l) => (
        <span className="flex flex-wrap gap-1">
          {(tagsOf.get(l.id) ?? []).slice(0, 2).map((id) => {
            const tag = scope.tags.find((t) => t.id === id)
            return tag ? <TagPill key={id} tag={tag} /> : null
          })}
        </span>
      ),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (l) => {
        const actions: RowAction[] = [{ label: 'Open lead', icon: EyeIcon, onSelect: () => openLead(l) }]
        if (canAssign)
          actions.push({
            label: 'Assign',
            icon: UserCheckIcon,
            onSelect: () => setDialog({ kind: 'assign', ids: [l.id] }),
          })
        if (canUpdate) {
          actions.push({
            label: 'Move stage',
            icon: ArrowRightLeftIcon,
            onSelect: () => setDialog({ kind: 'move', ids: [l.id] }),
          })
          actions.push({
            label: 'Tag',
            icon: TagsIcon,
            onSelect: () => setDialog({ kind: 'tag', ids: [l.id] }),
          })
        }
        return <RowActionsMenu label={l.contactName} actions={actions} />
      },
    },
  ]
  const { result } = table

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Leads"
        description={`Every ${crmLabel} lead of ${people.tenantName}: who owns it, where it is in the pipeline, and what needs fixing.`}
        crumbs={leadsCrumbs(scope, 'Leads')}
        badge={<Badge variant="secondary">{crmLabel}</Badge>}
        actions={
          <>
            {people.can('lead:export') && (
              <ExportButton
                rows={table.filteredRows}
                filename="leads.csv"
                columns={[
                  { header: 'Name', value: (l) => l.contactName },
                  { header: 'Email', value: (l) => l.email },
                  { header: 'Phone', value: (l) => l.phone },
                  { header: 'Status', value: (l) => STATUS_LABEL[l.status] },
                  { header: 'Interest', value: (l) => TEMPERATURE_LABEL[l.temperature] },
                  { header: 'Stage', value: (l) => scope.stages.stageName(l.stageId) },
                  { header: 'Primary agent', value: (l) => ownerName(l.primaryAgentUserId) },
                  { header: 'Source', value: (l) => sourceName(l.sourceId) },
                  { header: 'Estimated value', value: (l) => l.estimatedValue },
                  { header: 'Days in stage', value: (l) => l.daysInStage },
                  {
                    header: 'Records',
                    value: (l) => recordsText(recordsOf.get(l.id) ?? NO_RECORDS, people.crm),
                  },
                ]}
              />
            )}
            {people.can('lead:import') && (
              <Button variant="outline" onClick={() => setDialog({ kind: 'import' })}>
                <UploadIcon data-icon="inline-start" aria-hidden />
                Import leads
              </Button>
            )}
            {canCreate && (
              <Button onClick={() => setDialog({ kind: 'add' })}>
                <PlusIcon data-icon="inline-start" aria-hidden />
                Add lead
              </Button>
            )}
          </>
        }
      />

      <StatGrid>
        <StatCard
          label="Total leads"
          value={leads.length}
          hint={`${open.length} still being worked`}
          icon={ContactRoundIcon}
          {...trendProps(
            leads.map((l) => l.createdAt),
            communicationNow(),
          )}
        />
        <StatCard label="Hot leads" value={hot} hint="Open and ready to talk" icon={FlameIcon} />
        <StatCard
          label="Stuck leads"
          value={stuck}
          hint={stuck === 0 ? 'Every lead is moving' : 'Waiting too long in a stage'}
          icon={TimerIcon}
          valueClassName={stuck > 0 ? 'text-warning' : undefined}
        />
        <StatCard
          label="Data issues"
          value={openFlags + toReview}
          hint={`${openFlags} contact problems, ${toReview} duplicates`}
          icon={ShieldAlertIcon}
          valueClassName={openFlags + toReview > 0 ? 'text-warning' : undefined}
        />
      </StatGrid>

      <Tabs defaultValue="all" className="gap-6">
        <TabsList aria-label="Lead views">
          <TabsTrigger value="all">
            <ListIcon aria-hidden />
            All leads
          </TabsTrigger>
          <TabsTrigger value="stuck">
            <TimerIcon aria-hidden />
            Stuck
          </TabsTrigger>
          <TabsTrigger value="duplicates">
            <CopyCheckIcon aria-hidden />
            Duplicates
          </TabsTrigger>
          <TabsTrigger value="quality">
            <ShieldAlertIcon aria-hidden />
            Data quality
          </TabsTrigger>
        </TabsList>

        <TabsContent value="all">
          <Card>
            <CardHeader>
              <CardTitle>{view === 'list' ? 'All leads' : 'Lead pipeline'}</CardTitle>
              <CardDescription>
                {view === 'list'
                  ? 'Tick leads to assign, tag or move them together. Open a lead for its details, documents and history.'
                  : 'Drag a card to another phase to move the lead, or use the move menu on the card. A lead moves forward when its phase is finished.'}
              </CardDescription>
              {view === 'list' && chosen.length > 0 && (
                <CardAction className="flex flex-wrap items-center gap-2" data-slot="bulk-bar">
                  <Badge variant="secondary" className="tabular-nums">
                    {chosen.length} selected
                  </Badge>
                  {canAssign && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDialog({ kind: 'assign', ids: chosenIds })}
                    >
                      <UserCheckIcon data-icon="inline-start" aria-hidden />
                      Assign
                    </Button>
                  )}
                  {canUpdate && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setDialog({ kind: 'tag', ids: chosenIds })}
                      >
                        <TagsIcon data-icon="inline-start" aria-hidden />
                        Tag
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setDialog({ kind: 'move', ids: chosenIds })}
                      >
                        <ArrowRightLeftIcon data-icon="inline-start" aria-hidden />
                        Move stage
                      </Button>
                    </>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                    <XIcon data-icon="inline-start" aria-hidden />
                    Clear
                  </Button>
                </CardAction>
              )}
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div role="group" aria-label="Lead view" className="flex gap-1">
                  <Button
                    variant={view === 'list' ? 'default' : 'outline'}
                    size="sm"
                    aria-pressed={view === 'list'}
                    onClick={() => chooseView('list')}
                  >
                    <ListIcon data-icon="inline-start" aria-hidden />
                    List view
                  </Button>
                  <Button
                    variant={view === 'kanban' ? 'default' : 'outline'}
                    size="sm"
                    aria-pressed={view === 'kanban'}
                    onClick={() => chooseView('kanban')}
                  >
                    <LayoutGridIcon data-icon="inline-start" aria-hidden />
                    Kanban view
                  </Button>
                </div>
                <FilterSelect
                  label="Pipeline"
                  value={view === 'kanban' ? boardPipelineId : table.filters.pipeline}
                  onValueChange={(v) => table.setFilter('pipeline', v)}
                  allLabel={view === 'kanban' ? undefined : 'All pipelines'}
                  options={pipelines.map((pl) => ({ value: pl.id, label: pl.name }))}
                />
              </div>
              <FilterBar
                search={table.search}
                onSearchChange={table.setSearch}
                searchLabel="Search leads"
                searchPlaceholder="Search by name, email, phone or agent"
                canReset={table.isFiltered}
                onReset={table.reset}
              >
                <FilterSelect
                  label="Status"
                  value={table.filters.status}
                  onValueChange={(v) => table.setFilter('status', v)}
                  allLabel="All statuses"
                  options={LEAD_STATUSES.filter((s) => s !== 'MERGED').map((s) => ({
                    value: s,
                    label: STATUS_LABEL[s],
                  }))}
                />
                <FilterSelect
                  label="Interest"
                  value={table.filters.temperature}
                  onValueChange={(v) => table.setFilter('temperature', v)}
                  allLabel="Any interest"
                  options={TEMPERATURES.map((t) => ({ value: t, label: TEMPERATURE_LABEL[t] }))}
                />
                <FilterSelect
                  label="Primary agent"
                  value={table.filters.owner}
                  onValueChange={(v) => table.setFilter('owner', v)}
                  allLabel="Any agent"
                  options={[
                    { value: UNASSIGNED, label: 'Unassigned' },
                    ...people.users
                      .filter((u) => leads.some((l) => l.primaryAgentUserId === u.id))
                      .map((u) => ({ value: u.id, label: fullName(u) })),
                  ]}
                />
                <FilterSelect
                  label="Source"
                  value={table.filters.source}
                  onValueChange={(v) => table.setFilter('source', v)}
                  allLabel="Any source"
                  options={scope.sources
                    .filter((s) => leads.some((l) => l.sourceId === s.id))
                    .map((s) => ({ value: s.id, label: s.name }))}
                />
                <FilterSelect
                  label="Tag"
                  value={table.filters.tag}
                  onValueChange={(v) => table.setFilter('tag', v)}
                  allLabel="Any tag"
                  options={scope.tags
                    .filter((t) => scope.tagAssignments.some((a) => a.tagId === t.id))
                    .map((t) => ({ value: t.id, label: t.name }))}
                />
              </FilterBar>
              {view === 'kanban' ? (
                <LeadsKanban
                  scope={scope}
                  pipelineId={boardPipelineId}
                  leads={table.filteredRows}
                  sourceName={sourceName}
                  onMove={moveLead}
                />
              ) : (
                <>
                  <DataTable
                    rows={result.rows}
                    columns={columns}
                    getRowId={(l) => l.id}
                    sort={table.sort}
                    onSort={table.toggleSort}
                    caption="Leads"
                    empty={
                      <EmptyResults
                        icon={ContactRoundIcon}
                        title={leads.length === 0 ? 'No leads yet' : 'No leads match'}
                        description={
                          leads.length === 0
                            ? 'Add a lead, or import a list, to start your pipeline.'
                            : 'Nothing matches the search and filters. Try fewer filters.'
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
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="stuck">
          <StuckWorklist
            scope={scope}
            onOpen={openLead}
            onAssign={(l) => setDialog({ kind: 'assign', ids: [l.id] })}
          />
        </TabsContent>
        <TabsContent value="duplicates">
          <DuplicatesList scope={scope} />
        </TabsContent>
        <TabsContent value="quality">
          <DataQualityList scope={scope} />
        </TabsContent>
      </Tabs>

      <AssignLeadsDialog
        open={dialog?.kind === 'assign'}
        onOpenChange={(o) => !o && setDialog(null)}
        scope={scope}
        leadIds={dialog?.kind === 'assign' ? dialog.ids : []}
      />
      <TagLeadsDialog
        open={dialog?.kind === 'tag'}
        onOpenChange={(o) => !o && setDialog(null)}
        scope={scope}
        leadIds={dialog?.kind === 'tag' ? dialog.ids : []}
      />
      <MoveStageDialog
        open={dialog?.kind === 'move'}
        onOpenChange={(o) => !o && setDialog(null)}
        scope={scope}
        leadIds={dialog?.kind === 'move' ? dialog.ids : []}
        onBlocked={openGate}
      />
      <AddLeadDialog
        open={dialog?.kind === 'add'}
        onOpenChange={(o) => !o && setDialog(null)}
        scope={scope}
      />
      <ImportLeadsDialog
        open={dialog?.kind === 'import'}
        onOpenChange={(o) => !o && setDialog(null)}
        scope={scope}
      />
      {gateDialog}
      <span className="sr-only" aria-live="polite">
        {chosen.length > 0 ? `${chosen.length} leads selected` : ''}
      </span>
    </div>
  )
}
