'use client'

import {
  BuildingIcon,
  EyeIcon,
  GitBranchIcon,
  LayersIcon,
  ListIcon,
  NetworkIcon,
  PencilIcon,
  PlusIcon,
  UserRoundXIcon,
  UsersRoundIcon,
  type LucideIcon,
} from 'lucide-react'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import {
  TEAM_TYPE_LABEL,
  buildTeamTree,
  descendantIds,
  fullName,
  membersOf,
  nameOfTeam,
  type TeamNode,
} from '@/features/team-admin/people/people-data'
import { TeamDetailsSheet } from '@/features/team-admin/people/teams/team-details-sheet'
import { TeamFormDialog, type TeamFormKind } from '@/features/team-admin/people/teams/team-form-dialog'
import { TEAM_TYPES, type TeamType, type TeamUnit } from '@/features/team-admin/people/types'
import {
  peopleCrumbs,
  useTenantPeople,
  type TenantPeople,
} from '@/features/team-admin/people/use-tenant-people'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 10

const TYPE_ICON: Record<TeamType, LucideIcon> = {
  BRANCH: BuildingIcon,
  DEPARTMENT: LayersIcon,
  TEAM: UsersRoundIcon,
  SUB_TEAM: GitBranchIcon,
}

/** What the form dialog is open for. */
interface FormState {
  team: TeamUnit | null
  kind: TeamFormKind
  parentId?: string
}

/** Branches, departments, teams and sub-teams of the organization for the CRM, and who is in each. */
export function TeamsPage() {
  const scope = useTenantPeople()
  if (!scope) return <ComingSoonSkeleton />
  return <TeamsView scope={scope} />
}

function TeamsView({ scope }: { scope: TenantPeople }) {
  const { users, memberships } = scope
  const teams = useMemo(() => scope.teams.filter((t) => t.crm === scope.crm), [scope.teams, scope.crm])
  const branches = useMemo(() => teams.filter((t) => t.teamType === 'BRANCH'), [teams])
  const others = useMemo(() => teams.filter((t) => t.teamType !== 'BRANCH'), [teams])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState | null>(null)

  const managerName = (team: TeamUnit) => {
    const user = users.find((u) => u.id === team.managerUserId)
    return user ? fullName(user) : 'No manager'
  }
  const memberCount = (team: TeamUnit) => membersOf(memberships, team.id).length
  const tree = useMemo(() => buildTeamTree(teams), [teams])
  const selected = teams.find((t) => t.id === selectedId) ?? null

  const teamIds = new Set(teams.map((t) => t.id))
  const inTeams = new Set(memberships.filter((m) => teamIds.has(m.teamId)).map((m) => m.userId))
  const unassigned = users.filter((u) => u.status !== 'DEACTIVATED' && !inTeams.has(u.id)).length

  const canCreate = scope.can('team:create')
  const addTeam = () => setForm({ team: null, kind: 'team' })
  const addBranch = () => setForm({ team: null, kind: 'branch' })

  return (
    <div className="flex w-full flex-col gap-6" data-crm={scope.crm}>
      <PageHeader
        title="Teams & Branches"
        description={`How ${scope.tenantName} is organised in the ${crmOption(scope.crm).label}: branches, departments, teams and sub-teams, and who is in each.`}
        crumbs={peopleCrumbs(scope.crm, 'Teams & Branches')}
        badge={<Badge variant="secondary">{crmOption(scope.crm).label}</Badge>}
        actions={
          canCreate && (
            <>
              <Button variant="outline" onClick={addBranch}>
                <BuildingIcon data-icon="inline-start" aria-hidden />
                Add branch
              </Button>
              <Button onClick={addTeam}>
                <PlusIcon data-icon="inline-start" aria-hidden />
                Add team
              </Button>
            </>
          )
        }
      />

      <StatGrid>
        <StatCard
          label="Teams and branches"
          value={teams.length}
          hint={`${teams.filter((t) => t.status === 'ACTIVE').length} active`}
          icon={NetworkIcon}
        />
        <StatCard label="Branches" value={branches.length} hint="Offices and locations" icon={BuildingIcon} />
        <StatCard
          label="People in teams"
          value={inTeams.size}
          hint="Counted once each"
          icon={UsersRoundIcon}
        />
        <StatCard
          label="Not in a team"
          value={unassigned}
          hint={unassigned === 0 ? 'Everyone has a place' : 'Add them from a team'}
          icon={UserRoundXIcon}
          valueClassName={unassigned > 0 ? 'text-warning' : undefined}
        />
      </StatGrid>

      <Tabs defaultValue="hierarchy" className="gap-6">
        <TabsList>
          <TabsTrigger value="hierarchy">
            <NetworkIcon aria-hidden />
            Hierarchy
          </TabsTrigger>
          <TabsTrigger value="list">
            <ListIcon aria-hidden />
            All teams
          </TabsTrigger>
          <TabsTrigger value="branches">
            <BuildingIcon aria-hidden />
            All Branches
          </TabsTrigger>
        </TabsList>

        <TabsContent value="hierarchy">
          <Card>
            <CardHeader>
              <CardTitle>Organization chart</CardTitle>
              <CardDescription>Open a unit to see its members, or add a sub-unit under it.</CardDescription>
            </CardHeader>
            <CardContent>
              {tree.length === 0 ? (
                <EmptyResults
                  icon={NetworkIcon}
                  title="No teams yet"
                  description="Add a branch or a team to start your hierarchy."
                  action={
                    canCreate ? (
                      <div className="flex flex-wrap justify-center gap-2">
                        <Button size="sm" variant="outline" onClick={addBranch}>
                          <BuildingIcon data-icon="inline-start" aria-hidden />
                          Add branch
                        </Button>
                        <Button size="sm" onClick={addTeam}>
                          <PlusIcon data-icon="inline-start" aria-hidden />
                          Add team
                        </Button>
                      </div>
                    ) : undefined
                  }
                />
              ) : (
                <ul className="flex flex-col gap-2" aria-label="Organization chart">
                  {tree.map((node) => (
                    <TreeNode
                      key={node.team.id}
                      node={node}
                      managerName={managerName}
                      memberCount={memberCount}
                      onSelect={(team) => setSelectedId(team.id)}
                    />
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="list">
          <UnitsTable
            scope={scope}
            kind="teams"
            units={others}
            allUnits={teams}
            onSelect={(team) => setSelectedId(team.id)}
            onEdit={(team) => setForm({ team, kind: 'team' })}
            onAddChild={(team) => setForm({ team: null, kind: 'team', parentId: team.id })}
            onAdd={addTeam}
          />
        </TabsContent>

        <TabsContent value="branches">
          <UnitsTable
            scope={scope}
            kind="branches"
            units={branches}
            allUnits={teams}
            onSelect={(team) => setSelectedId(team.id)}
            onEdit={(team) => setForm({ team, kind: 'branch' })}
            onAddChild={(team) => setForm({ team: null, kind: 'team', parentId: team.id })}
            onAdd={addBranch}
          />
        </TabsContent>
      </Tabs>

      <TeamFormDialog
        open={form !== null}
        team={form?.team ?? null}
        kind={form?.kind}
        defaultParentId={form?.parentId}
        onOpenChange={(open) => !open && setForm(null)}
        scope={scope}
      />
      <TeamDetailsSheet
        team={selected}
        scope={scope}
        onClose={() => setSelectedId(null)}
        onEdit={(team) => {
          setSelectedId(null)
          setForm({ team, kind: team.teamType === 'BRANCH' ? 'branch' : 'team' })
        }}
        onAddChild={(team) => {
          setSelectedId(null)
          setForm({ team: null, kind: 'team', parentId: team.id })
        }}
      />
    </div>
  )
}

type Filters = { type: string; status: string }
const INITIAL_FILTERS: Filters = { type: ALL, status: ALL }
const filterPredicates = {
  type: (team: TeamUnit, value: string) => team.teamType === value,
  status: (team: TeamUnit, value: string) => team.status === value,
}

/**
 * A table of units: the departments, teams and sub-teams ("All teams"), or the branches ("All Branches"). A branch has no
 * type or parent to show; it shows how many units sit under it and how many people work in it and them.
 */
function UnitsTable({
  scope,
  kind,
  units,
  allUnits,
  onSelect,
  onEdit,
  onAddChild,
  onAdd,
}: {
  scope: TenantPeople
  kind: 'teams' | 'branches'
  units: readonly TeamUnit[]
  /** Every unit of the CRM, to name what a unit sits under and to count what sits under a branch. */
  allUnits: readonly TeamUnit[]
  onSelect: (team: TeamUnit) => void
  onEdit: (team: TeamUnit) => void
  onAddChild: (team: TeamUnit) => void
  onAdd: () => void
}) {
  const { users, memberships } = scope
  const isBranches = kind === 'branches'
  const noun = isBranches ? 'branches' : 'teams'
  const canCreate = scope.can('team:create')

  const managerName = (team: TeamUnit) => {
    const user = users.find((u) => u.id === team.managerUserId)
    return user ? fullName(user) : 'No manager'
  }
  const memberCount = (team: TeamUnit) => membersOf(memberships, team.id).length
  /** Units under a branch, at any depth. */
  const unitsUnder = (team: TeamUnit) => descendantIds(allUnits, team.id).size - 1
  /** People in a branch or anything under it, counted once each. */
  const peopleIn = (team: TeamUnit) => {
    const ids = descendantIds(allUnits, team.id)
    return new Set(memberships.filter((m) => ids.has(m.teamId)).map((m) => m.userId)).size
  }

  const sortValues = useMemo(() => {
    const people = (t: TeamUnit) => {
      const ids = descendantIds(allUnits, t.id)
      return new Set(memberships.filter((m) => ids.has(m.teamId)).map((m) => m.userId)).size
    }
    return {
      name: (t: TeamUnit) => t.name,
      type: (t: TeamUnit) => TEAM_TYPES.indexOf(t.teamType),
      manager: (t: TeamUnit) => {
        const user = users.find((u) => u.id === t.managerUserId)
        return user ? fullName(user) : ''
      },
      members: (t: TeamUnit) => membersOf(memberships, t.id).length,
      units: (t: TeamUnit) => descendantIds(allUnits, t.id).size,
      people,
    }
  }, [users, memberships, allUnits])

  const table = useTableState({
    rows: units,
    searchText: (t) =>
      `${t.name} ${TEAM_TYPE_LABEL[t.teamType]} ${managerName(t)} ${nameOfTeam(allUnits, t.parentTeamId)}`,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'name', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })

  const nameColumn: Column<TeamUnit> = {
    id: 'name',
    header: isBranches ? 'Branch' : 'Team',
    sortable: true,
    cell: (team) => {
      const Icon = TYPE_ICON[team.teamType]
      return (
        <button
          type="button"
          className="hover:bg-muted/60 -m-1 flex items-center gap-3 rounded-lg p-1 text-left"
          onClick={() => onSelect(team)}
        >
          <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
            <Icon className="size-4" aria-hidden />
          </span>
          <span className="font-medium">{team.name}</span>
        </button>
      )
    },
  }
  const statusColumn: Column<TeamUnit> = {
    id: 'status',
    header: 'Status',
    cell: (team) => (
      <StatusBadge tone={team.status === 'ACTIVE' ? 'success' : 'neutral'}>
        {team.status === 'ACTIVE' ? 'Active' : 'Inactive'}
      </StatusBadge>
    ),
  }
  const managerColumn: Column<TeamUnit> = {
    id: 'manager',
    header: 'Manager',
    sortable: true,
    hideBelow: 'md',
    cell: (team) => managerName(team),
  }
  const actionsColumn: Column<TeamUnit> = {
    id: 'actions',
    header: 'Action',
    srOnlyHeader: true,
    className: 'w-20 text-center',
    cell: (team) => {
      const actions: RowAction[] = [{ label: 'View details', icon: EyeIcon, onSelect: () => onSelect(team) }]
      if (scope.can('team:update')) {
        actions.push({ label: 'Edit', icon: PencilIcon, onSelect: () => onEdit(team) })
      }
      if (canCreate && team.status === 'ACTIVE') {
        actions.push({
          label: isBranches ? 'Add team here' : 'Add sub-unit',
          icon: PlusIcon,
          onSelect: () => onAddChild(team),
        })
      }
      return <RowActionsMenu label={team.name} actions={actions} />
    },
  }

  const columns: Column<TeamUnit>[] = isBranches
    ? [
        nameColumn,
        managerColumn,
        {
          id: 'units',
          header: 'Teams under it',
          sortable: true,
          hideBelow: 'sm',
          className: 'tabular-nums',
          cell: (team) => unitsUnder(team),
        },
        {
          id: 'people',
          header: 'People',
          sortable: true,
          className: 'tabular-nums',
          cell: (team) => peopleIn(team),
        },
        statusColumn,
        actionsColumn,
      ]
    : [
        nameColumn,
        {
          id: 'type',
          header: 'Type',
          sortable: true,
          hideBelow: 'sm',
          cell: (team) => <Badge variant="outline">{TEAM_TYPE_LABEL[team.teamType]}</Badge>,
        },
        {
          id: 'parent',
          header: 'Sits under',
          hideBelow: 'lg',
          className: 'text-muted-foreground',
          cell: (team) => (team.parentTeamId ? nameOfTeam(allUnits, team.parentTeamId) : 'Top level'),
        },
        managerColumn,
        {
          id: 'members',
          header: 'Members',
          sortable: true,
          className: 'tabular-nums',
          cell: (team) => memberCount(team),
        },
        statusColumn,
        actionsColumn,
      ]

  const { result } = table

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isBranches ? 'All branches' : 'All teams'}</CardTitle>
        <CardDescription>
          {isBranches
            ? 'Every branch: an office or location with its teams and departments under it.'
            : 'Every department, team and sub-team.'}
        </CardDescription>
        <CardAction>
          <ExportButton
            rows={table.filteredRows}
            filename={`${noun}.csv`}
            columns={
              isBranches
                ? [
                    { header: 'Branch', value: (t) => t.name },
                    { header: 'Manager', value: (t) => managerName(t) },
                    { header: 'Teams under it', value: (t) => unitsUnder(t) },
                    { header: 'People', value: (t) => peopleIn(t) },
                    { header: 'Status', value: (t) => t.status },
                  ]
                : [
                    { header: 'Name', value: (t) => t.name },
                    { header: 'Type', value: (t) => TEAM_TYPE_LABEL[t.teamType] },
                    { header: 'Sits under', value: (t) => nameOfTeam(allUnits, t.parentTeamId) },
                    { header: 'Manager', value: (t) => managerName(t) },
                    { header: 'Members', value: (t) => memberCount(t) },
                    { header: 'Status', value: (t) => t.status },
                  ]
            }
          />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <FilterBar
          search={table.search}
          onSearchChange={table.setSearch}
          searchLabel={isBranches ? 'Search branches' : 'Search teams'}
          searchPlaceholder="Search by name or manager"
          canReset={table.isFiltered}
          onReset={table.reset}
        >
          {!isBranches && (
            <FilterSelect
              label="Type"
              value={table.filters.type}
              onValueChange={(v) => table.setFilter('type', v)}
              allLabel="All types"
              options={TEAM_TYPES.filter((value) => value !== 'BRANCH').map((value) => ({
                value,
                label: TEAM_TYPE_LABEL[value],
              }))}
            />
          )}
          <FilterSelect
            label="Status"
            value={table.filters.status}
            onValueChange={(v) => table.setFilter('status', v)}
            allLabel="All statuses"
            options={[
              { value: 'ACTIVE', label: 'Active' },
              { value: 'INACTIVE', label: 'Inactive' },
            ]}
          />
        </FilterBar>
        <DataTable
          rows={result.rows}
          columns={columns}
          getRowId={(team) => team.id}
          sort={table.sort}
          onSort={table.toggleSort}
          caption={isBranches ? 'Branches' : 'Teams'}
          empty={
            <EmptyResults
              icon={isBranches ? BuildingIcon : NetworkIcon}
              title={units.length === 0 ? `No ${noun} yet` : `No ${noun} match`}
              description={
                units.length === 0
                  ? isBranches
                    ? 'Add a branch for each office or location.'
                    : 'Add a team to start working leads together.'
                  : 'Nothing matches the search and filters. Try fewer filters.'
              }
              onReset={table.isFiltered ? table.reset : undefined}
              action={
                units.length === 0 && canCreate ? (
                  <Button size="sm" onClick={onAdd}>
                    <PlusIcon data-icon="inline-start" aria-hidden />
                    {isBranches ? 'Add branch' : 'Add team'}
                  </Button>
                ) : undefined
              }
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

function TreeNode({
  node,
  managerName,
  memberCount,
  onSelect,
}: {
  node: TeamNode
  managerName: (team: TeamUnit) => string
  memberCount: (team: TeamUnit) => number
  onSelect: (team: TeamUnit) => void
}) {
  const { team } = node
  const Icon = TYPE_ICON[team.teamType]
  const count = memberCount(team)
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(team)}
        className={cn(
          'hover:bg-muted/60 focus-visible:ring-ring bg-card flex w-full items-center gap-3 rounded-xl border p-3 text-left shadow-xs outline-none focus-visible:ring-2',
          team.status === 'INACTIVE' && 'opacity-60',
        )}
      >
        <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-lg">
          <Icon className="size-5" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{team.name}</span>
          <span className="text-muted-foreground truncate text-xs">
            {TEAM_TYPE_LABEL[team.teamType]} · Led by {managerName(team)}
          </span>
        </span>
        {team.status === 'INACTIVE' && <Badge variant="outline">Inactive</Badge>}
        <Badge variant="secondary" className="shrink-0 tabular-nums">
          {count} {count === 1 ? 'member' : 'members'}
        </Badge>
      </button>
      {node.children.length > 0 && (
        <ul className="border-border mt-2 ml-5 flex flex-col gap-2 border-l-2 pl-4 sm:ml-8 sm:pl-6">
          {node.children.map((child) => (
            <TreeNode
              key={child.team.id}
              node={child}
              managerName={managerName}
              memberCount={memberCount}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </li>
  )
}
