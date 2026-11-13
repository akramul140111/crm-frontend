'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import {
  CableIcon,
  ListIcon,
  PlugZapIcon,
  PlusIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  WaypointsIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { SelectField, TextField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { StatusBadge } from '@/components/admin/status-badge'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatAgo, humanize } from '@/features/super-admin/platform-control/shared/format'
import { leadsCrumbs } from '@/features/team-admin/leads-crm/leads/leads-page'
import { sourceHref } from '@/features/team-admin/leads-crm/sources/source-href'
import {
  STATE_LABEL,
  STATE_TONE,
  connectionState,
  type ConnectionState,
} from '@/features/team-admin/leads-crm/sources/source-detail-data'
import {
  VERTICAL,
  nextId,
  sourceCategoryLabel,
  sourceStats,
} from '@/features/team-admin/leads-crm/leads-data'
import type { LeadSource } from '@/features/team-admin/leads-crm/types'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { usd } from '@/features/team-admin/people/users/format'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { selectLeadsState, sourceAdded, sourceToggled } from '@/redux/team-admin/leads-slice'

const PAGE_SIZE = 10

/** The connection kinds that bring leads in: lead aggregators, ads, loan systems, MLS feeds and text messaging. */
const INTAKE_CATEGORIES = new Set(['LEAD_SOURCE', 'ADS', 'LOS', 'IDX_MLS', 'SMS'])

const CUSTOM_CATEGORIES = ['REFERRAL', 'EVENT', 'ORGANIC', 'WIDGET', 'RETENTION', 'IMPORT']

/** Where leads come from: each source with how well its leads do, whether it is on, and the connections behind it. */
export function LeadSourcesPage() {
  const scope = useTenantLeads()
  if (!scope) return <ComingSoonSkeleton />
  return <SourcesView scope={scope} />
}

interface Row {
  source: LeadSource
  state: ConnectionState
  on: boolean
  leads: number
  conversionPct: number | null
  value: number
}

function SourcesView({ scope }: { scope: TenantLeads }) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const canUpdate = people.can('lead:update')
  const [adding, setAdding] = useState(false)

  const rows = useMemo<Row[]>(
    () =>
      scope.sources.map((source) => {
        const stats = sourceStats(source.id, scope.leads)
        return {
          source,
          state: connectionState(source, scope.connections),
          on: !scope.switchedOff.has(source.id),
          leads: stats.leads,
          conversionPct: stats.conversionPct,
          value: stats.value,
        }
      }),
    [scope],
  )
  const connections = useMemo(
    () => scope.connections.filter((c) => INTAKE_CATEGORIES.has(c.category)),
    [scope.connections],
  )
  const withLeads = rows.filter((r) => r.leads >= 2 && r.conversionPct != null)
  const best = [...withLeads].sort((a, b) => (b.conversionPct ?? 0) - (a.conversionPct ?? 0))[0]
  const problems = connections.filter((c) => c.status !== 'CONNECTED').length

  const table = useTableState({
    rows,
    searchText: (r) => `${r.source.name} ${sourceCategoryLabel(r.source.category)}`,
    filterPredicates: {
      category: (r: Row, v: string) => r.source.category === v,
      state: (r: Row, v: string) => (v === 'OFF' ? !r.on : r.on),
    },
    initialFilters: { category: ALL, state: ALL },
    sortValues: {
      name: (r: Row) => r.source.name,
      leads: (r: Row) => r.leads,
      conversion: (r: Row) => r.conversionPct ?? -1,
      value: (r: Row) => r.value,
    },
    initialSort: { columnId: 'leads', direction: 'desc' },
    pageSize: PAGE_SIZE,
  })

  const columns: Column<Row>[] = [
    {
      id: 'name',
      header: 'Source',
      sortable: true,
      cell: (r) => (
        <span className="flex flex-col">
          <span className="font-medium">
            <Link
              href={sourceHref(people.crm, r.source.id)}
              className="hover:text-primary underline-offset-4 hover:underline"
            >
              {r.source.name}
            </Link>{' '}
            {!r.source.isSystem && <Badge variant="outline">Yours</Badge>}
          </span>
          <span className="text-muted-foreground text-xs">{sourceCategoryLabel(r.source.category)}</span>
        </span>
      ),
    },
    {
      id: 'state',
      header: 'Connection',
      hideBelow: 'md',
      cell: (r) => <StatusBadge tone={STATE_TONE[r.state]}>{STATE_LABEL[r.state]}</StatusBadge>,
    },
    { id: 'leads', header: 'Leads', sortable: true, className: 'tabular-nums', cell: (r) => r.leads },
    {
      id: 'conversion',
      header: 'Converted',
      sortable: true,
      hideBelow: 'sm',
      className: 'tabular-nums',
      cell: (r) => (r.conversionPct == null ? '—' : `${r.conversionPct}%`),
    },
    {
      id: 'value',
      header: 'Pipeline value',
      sortable: true,
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (r) => (r.value === 0 ? '—' : usd(r.value)),
    },
    {
      id: 'on',
      header: 'Taking leads',
      className: 'w-32',
      cell: (r) =>
        canUpdate ? (
          <Switch
            aria-label={`${r.source.name} takes leads`}
            checked={r.on}
            onCheckedChange={() => {
              dispatch(sourceToggled({ tenantId: people.tenantId, sourceId: r.source.id }))
              notify.success(
                r.on ? 'Source turned off' : 'Source turned on',
                `${r.source.name} in this session only.`,
              )
            }}
          />
        ) : (
          <StatusBadge tone={r.on ? 'success' : 'neutral'}>{r.on ? 'On' : 'Off'}</StatusBadge>
        ),
    },
  ]
  const { result } = table
  const categories = [...new Set(scope.sources.map((s) => s.category))]

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <PageHeader
        title="Lead Sources"
        description={`Where ${crmOption(people.crm).label} leads come from, how well each source does, and the connections that bring them in.`}
        crumbs={leadsCrumbs(scope, 'Lead Sources')}
        badge={<Badge variant="secondary">{crmOption(people.crm).label}</Badge>}
        actions={
          canUpdate && (
            <Button onClick={() => setAdding(true)}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              Add source
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard
          label="Sources taking leads"
          value={rows.filter((r) => r.on).length}
          hint={`${rows.length} available for this CRM`}
          icon={PlugZapIcon}
        />
        <StatCard
          label="Leads in this CRM"
          value={scope.leads.length}
          hint="Across every source"
          icon={WaypointsIcon}
        />
        <StatCard
          label="Best converting source"
          value={best ? best.source.name : 'Not enough data'}
          hint={
            best
              ? `${best.conversionPct}% of ${best.leads} leads converted`
              : 'Needs a source with 2 or more leads'
          }
          icon={TrendingUpIcon}
          valueClassName="text-lg"
        />
        <StatCard
          label="Connection problems"
          value={problems}
          hint={problems === 0 ? 'Every connection is working' : 'A connection has an error'}
          icon={TriangleAlertIcon}
          valueClassName={problems > 0 ? 'text-warning' : undefined}
        />
      </StatGrid>

      <Tabs defaultValue="sources" className="gap-6">
        <TabsList aria-label="Lead source views">
          <TabsTrigger value="sources">
            <ListIcon aria-hidden />
            Sources
          </TabsTrigger>
          <TabsTrigger value="connections">
            <CableIcon aria-hidden />
            Connections
          </TabsTrigger>
        </TabsList>

        <TabsContent value="sources">
          <Card>
            <CardHeader>
              <CardTitle>All sources</CardTitle>
              <CardDescription>
                Turn a source off to stop taking its leads. Its existing leads stay.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <FilterBar
                search={table.search}
                onSearchChange={table.setSearch}
                searchLabel="Search sources"
                searchPlaceholder="Search by source or kind"
                canReset={table.isFiltered}
                onReset={table.reset}
              >
                <FilterSelect
                  label="Kind"
                  value={table.filters.category}
                  onValueChange={(v) => table.setFilter('category', v)}
                  allLabel="All kinds"
                  options={categories.map((c) => ({ value: c, label: sourceCategoryLabel(c) }))}
                />
                <FilterSelect
                  label="Taking leads"
                  value={table.filters.state}
                  onValueChange={(v) => table.setFilter('state', v)}
                  allLabel="On or off"
                  options={[
                    { value: 'ON', label: 'On' },
                    { value: 'OFF', label: 'Off' },
                  ]}
                />
              </FilterBar>
              <DataTable
                rows={result.rows}
                columns={columns}
                getRowId={(r) => r.source.id}
                sort={table.sort}
                onSort={table.toggleSort}
                caption="Lead sources"
                empty={
                  <EmptyResults
                    icon={PlugZapIcon}
                    title={rows.length === 0 ? 'No sources' : 'No sources match'}
                    description={
                      rows.length === 0
                        ? 'Sources for this CRM will be listed here.'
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
                noun="sources"
                onPageChange={table.setPage}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="connections">
          <Card>
            <CardHeader>
              <CardTitle>Connections</CardTitle>
              <CardDescription>
                The outside services that send your organization leads, and when each last synced.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {connections.length === 0 ? (
                <EmptyResults
                  icon={CableIcon}
                  title="No connections yet"
                  description="Lead aggregators, ad accounts and loan systems you connect will be listed here."
                />
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2" aria-label="Connections">
                  {connections.map((c) => (
                    <li key={c.id} className="flex flex-col gap-1.5 rounded-xl border p-4">
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-medium">{c.name}</span>
                        <StatusBadge tone={c.status === 'CONNECTED' ? 'success' : 'danger'}>
                          {c.status === 'CONNECTED' ? 'Connected' : humanize(c.status)}
                        </StatusBadge>
                      </span>
                      <span className="text-muted-foreground text-xs">{humanize(c.category)}</span>
                      <span className="text-sm">
                        {c.lastSyncAt ? `Last synced ${formatAgo(c.lastSyncAt)}` : 'Never synced'}
                      </span>
                      {c.lastError && <span className="text-destructive text-xs">{c.lastError}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <AddSourceDialog open={adding} onOpenChange={setAdding} scope={scope} />
    </div>
  )
}

const sourceSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(60, 'Use 60 characters or fewer'),
  category: z.string().min(1, 'Choose a kind'),
})
type SourceValues = z.infer<typeof sourceSchema>

/** Adds a source of the organization's own, such as a local event or a partner it works with. */
function AddSourceDialog({
  open,
  onOpenChange,
  scope,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  scope: TenantLeads
}) {
  const dispatch = useAppDispatch()
  const everyone = useAppSelector(selectLeadsState)
  const { control, handleSubmit, setError } = useForm<SourceValues>({
    resolver: zodResolver(sourceSchema),
    defaultValues: { name: '', category: '' },
  })
  const onSubmit = (v: SourceValues) => {
    if (scope.sources.some((s) => s.name.toLowerCase() === v.name.trim().toLowerCase())) {
      return setError('name', { message: 'Another source already has this name' })
    }
    dispatch(
      sourceAdded({
        id: nextId('source', everyone.sources),
        tenantId: scope.people.tenantId,
        name: v.name.trim(),
        category: v.category,
        verticals: [VERTICAL[scope.people.crm]],
        integrationId: null,
        isSystem: false,
      }),
    )
    notify.success('Source added', `${v.name.trim()} was added in this session only.`)
    onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a source</DialogTitle>
          <DialogDescription>
            For leads that come from somewhere the built-in sources do not cover. Sample data: it stays in
            this browser tab.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
            <FieldGroup>
              <TextField control={control} name="name" label="Source name" autoComplete="off" />
              <SelectField
                control={control}
                name="category"
                label="Kind"
                options={CUSTOM_CATEGORIES.map((c) => ({ value: c, label: sourceCategoryLabel(c) }))}
                placeholder="Choose a kind"
              />
            </FieldGroup>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit">Add source</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
