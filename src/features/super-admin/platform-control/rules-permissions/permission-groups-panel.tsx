'use client'

import { LayersIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import {
  permissionGroups,
  scopeAt,
  type GroupScope,
  type PermissionGroup,
} from '@/features/super-admin/platform-control/rules-permissions/rbac-model'
import { useAppSelector } from '@/redux/hooks'
import { selectMatrix, selectRoles } from '@/redux/platform-control/rules-permissions-slice'

const PAGE_SIZE = 8

export const groupScopeLabel = (scope: GroupScope) =>
  scope === 'SHARED' ? 'Shared by both CRMs' : crmOption(scope).label

type Filters = { scope: string }
const INITIAL_FILTERS: Filters = { scope: ALL }

const searchText = (group: PermissionGroup) =>
  `${group.group} ${group.permissions.map((p) => `${p.key} ${p.description}`).join(' ')}`

const filterPredicates = { scope: (group: PermissionGroup, value: string) => group.scope === value }

/** The permission groups of the matrix, marking which are shared and which belong to one CRM. */
export function PermissionGroupsPanel() {
  const matrix = useAppSelector(selectMatrix)
  const roles = useAppSelector(selectRoles)
  const [expanded, setExpanded] = useState<string | null>(null)

  const rolesWithAccess = useMemo(
    () =>
      new Map(
        permissionGroups.map((group) => [
          group.group,
          roles.filter((role) => group.permissions.some((p) => scopeAt(matrix, p.key, role.code, roles)))
            .length,
        ]),
      ),
    [matrix, roles],
  )

  const sortValues = useMemo(
    () => ({
      group: (group: PermissionGroup) => group.group,
      permissions: (group: PermissionGroup) => group.permissions.length,
      scope: (group: PermissionGroup) => group.scope,
      roles: (group: PermissionGroup) => rolesWithAccess.get(group.group) ?? 0,
    }),
    [rolesWithAccess],
  )

  const table = useTableState({
    rows: permissionGroups,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'group', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })

  const columns: Column<PermissionGroup>[] = [
    {
      id: 'group',
      header: 'Permission group',
      sortable: true,
      cell: (group) => (
        <div className="flex min-w-40 flex-col">
          <button
            type="button"
            className="text-primary text-left font-medium underline-offset-4 hover:underline"
            aria-expanded={expanded === group.group}
            onClick={() => setExpanded(expanded === group.group ? null : group.group)}
          >
            {group.group}
          </button>
          {expanded === group.group && (
            <ul className="text-muted-foreground mt-1 flex max-w-xl flex-col gap-0.5 text-xs whitespace-normal">
              {group.permissions.map((permission) => (
                <li key={permission.key}>
                  <span className="text-foreground">{permission.key}</span>: {permission.description}
                </li>
              ))}
            </ul>
          )}
        </div>
      ),
    },
    {
      id: 'scope',
      header: 'Applies to',
      sortable: true,
      cell: (group) => (
        <Badge variant={group.scope === 'SHARED' ? 'outline' : 'secondary'}>
          {groupScopeLabel(group.scope)}
        </Badge>
      ),
    },
    {
      id: 'permissions',
      header: 'Permissions',
      sortable: true,
      className: 'tabular-nums',
      cell: (group) => group.permissions.length,
    },
    {
      id: 'roles',
      header: 'Roles with access',
      sortable: true,
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (group) => rolesWithAccess.get(group.group) ?? 0,
    },
    {
      id: 'denied',
      header: 'Denied to every role',
      hideBelow: 'lg',
      className: 'tabular-nums',
      cell: (group) => group.deniedCount,
    },
  ]

  const { result } = table

  return (
    <Card>
      <CardHeader>
        <CardTitle>Permission groups</CardTitle>
        <CardDescription>
          The permission keys of the matrix, in groups. A group for one CRM is only shown in that CRM’s view
          of the matrix; the rest are shared. Open a group to see its keys.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <FilterBar
          search={table.search}
          onSearchChange={table.setSearch}
          searchLabel="Search permission groups"
          searchPlaceholder="Search by group or permission"
          canReset={table.isFiltered}
          onReset={table.reset}
        >
          <FilterSelect
            label="Applies to"
            value={table.filters.scope}
            onValueChange={(value) => table.setFilter('scope', value)}
            allLabel="Shared and CRM-specific"
            options={[
              { value: 'SHARED', label: 'Shared by both CRMs' },
              { value: 'mortgage', label: 'Mortgage CRM only' },
              { value: 'realtor', label: 'Realtor CRM only' },
            ]}
          />
        </FilterBar>
        <DataTable
          rows={result.rows}
          columns={columns}
          getRowId={(group) => group.group}
          sort={table.sort}
          onSort={table.toggleSort}
          caption="Permission groups"
          empty={
            <EmptyResults
              icon={LayersIcon}
              title="No groups match"
              description="Nothing matches the search and filters. Try fewer filters."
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
          noun="groups"
          onPageChange={table.setPage}
        />
      </CardContent>
    </Card>
  )
}
