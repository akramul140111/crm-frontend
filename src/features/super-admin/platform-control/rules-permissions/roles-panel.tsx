'use client'

import { EyeIcon, PlusIcon, ShieldIcon, Trash2Icon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DataTable, type Column } from '@/components/admin/data-table'
import { DetailList } from '@/components/admin/detail-list'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { ALL } from '@/components/admin/table-state'
import { TablePagination } from '@/components/admin/table-pagination'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { RoleFormDialog } from '@/features/super-admin/platform-control/rules-permissions/role-form-dialog'
import {
  USER_ROLE_ID,
  roleNote,
  summarizeRole,
} from '@/features/super-admin/platform-control/rules-permissions/rbac-model'
import { ScopeChip } from '@/features/super-admin/platform-control/rules-permissions/scope-chip'
import {
  RBAC_ROLE_CLASSES,
  RBAC_SCOPES,
  RBAC_SCOPE_LABEL,
  type RbacRole,
} from '@/mocks/platform-control/rbac-matrix'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { selectPlatformUsers } from '@/redux/platform-control/directory-slice'
import { roleRemoved, selectMatrix, selectRoles } from '@/redux/platform-control/rules-permissions-slice'

const PAGE_SIZE = 10

type Filters = { roleClass: string }
const INITIAL_FILTERS: Filters = { roleClass: ALL }

const searchText = (role: RbacRole) => `${role.name} ${role.code} ${role.roleClass}`

const filterPredicates = { roleClass: (role: RbacRole, value: string) => role.roleClass === value }

/** The roles of the matrix, how many people hold each, and what each is allowed now. */
export function RolesPanel() {
  const dispatch = useAppDispatch()
  const users = useAppSelector(selectPlatformUsers)
  const matrix = useAppSelector(selectMatrix)
  const roles = useAppSelector(selectRoles)
  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [removingCode, setRemovingCode] = useState<string | null>(null)

  const holders = useMemo(() => {
    const counts = new Map<string, number>()
    for (const user of users) counts.set(user.roleId, (counts.get(user.roleId) ?? 0) + 1)
    return (role: RbacRole) => counts.get(USER_ROLE_ID[role.code]) ?? 0
  }, [users])

  const summaries = useMemo(
    () => new Map(roles.map((role) => [role.code, summarizeRole(role.code, matrix, roles)])),
    [matrix, roles],
  )

  const sortValues = useMemo(
    () => ({
      name: (role: RbacRole) => role.name,
      roleClass: (role: RbacRole) => role.roleClass,
      users: holders,
      permissions: (role: RbacRole) => summaries.get(role.code)?.total ?? 0,
    }),
    [holders, summaries],
  )

  const table = useTableState({
    rows: roles,
    searchText,
    filterPredicates,
    initialFilters: INITIAL_FILTERS,
    sortValues,
    initialSort: { columnId: 'roleClass', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })
  const selected = roles.find((role) => role.code === selectedCode) ?? null
  const selectedSummary = selected ? summaries.get(selected.code) : undefined
  const removing = roles.find((role) => role.code === removingCode) ?? null

  const columns: Column<RbacRole>[] = [
    {
      id: 'name',
      header: 'Role',
      sortable: true,
      cell: (role) => (
        <button
          type="button"
          className="text-primary text-left font-medium underline-offset-4 hover:underline"
          onClick={() => setSelectedCode(role.code)}
        >
          {role.name}
        </button>
      ),
    },
    { id: 'code', header: 'Code', hideBelow: 'sm', cell: (role) => role.code },
    { id: 'roleClass', header: 'Type', sortable: true, hideBelow: 'sm', cell: (role) => role.roleClass },
    {
      id: 'users',
      header: 'Users',
      sortable: true,
      className: 'tabular-nums',
      cell: (role) => holders(role),
    },
    {
      id: 'permissions',
      header: 'Permissions allowed',
      sortable: true,
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (role) => summaries.get(role.code)?.total ?? 0,
    },
    {
      id: 'source',
      header: 'Source',
      hideBelow: 'xl',
      cell: (role) => <Badge variant="outline">{role.custom ? 'Custom' : 'Preset'}</Badge>,
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (role) => {
        const actions: RowAction[] = [
          { label: 'View details', icon: EyeIcon, onSelect: () => setSelectedCode(role.code) },
        ]
        if (role.custom) {
          actions.push({
            label: 'Delete role',
            icon: Trash2Icon,
            destructive: true,
            separated: true,
            onSelect: () => setRemovingCode(role.code),
          })
        }
        return <RowActionsMenu label={role.name} actions={actions} />
      },
    },
  ]

  const { result } = table
  const note = selected ? roleNote(selected) : null

  return (
    <Card>
      <CardHeader>
        <CardTitle>Roles</CardTitle>
        <CardDescription>
          The 19 roles of the permission matrix, and any role you add. Change what a role may do in the
          Permission Matrix tab.
        </CardDescription>
        <CardAction>
          <Button onClick={() => setAdding(true)}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            Add role
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <FilterBar
          search={table.search}
          onSearchChange={table.setSearch}
          searchLabel="Search roles"
          searchPlaceholder="Search by role"
          canReset={table.isFiltered}
          onReset={table.reset}
        >
          <FilterSelect
            label="Role type"
            value={table.filters.roleClass}
            onValueChange={(value) => table.setFilter('roleClass', value)}
            allLabel="All types"
            options={RBAC_ROLE_CLASSES.map((roleClass) => ({ value: roleClass, label: roleClass }))}
          />
        </FilterBar>
        <DataTable
          rows={result.rows}
          columns={columns}
          getRowId={(role) => role.code}
          sort={table.sort}
          onSort={table.toggleSort}
          caption="Roles"
          empty={
            <EmptyResults
              icon={ShieldIcon}
              title="No roles match"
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
          noun="roles"
          onPageChange={table.setPage}
        />
      </CardContent>

      <RoleFormDialog open={adding} onOpenChange={setAdding} />

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemovingCode(null)}
        title="Delete this role?"
        description={
          <>
            {removing?.name} will be removed from the Roles tab and the Permission Matrix, with its
            permissions. Sample data: no real user is affected.
          </>
        }
        confirmLabel="Delete role"
        destructive
        onConfirm={() => {
          if (!removing) return
          dispatch(roleRemoved(removing.code))
          if (selectedCode === removing.code) setSelectedCode(null)
          notify.success('Role deleted', `${removing.name} was removed in this session only.`)
          setRemovingCode(null)
        }}
      />

      <Sheet open={selected !== null} onOpenChange={(open) => !open && setSelectedCode(null)}>
        <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-lg">
          {selected && selectedSummary && (
            <>
              <SheetHeader>
                <SheetTitle>{selected.name}</SheetTitle>
                <SheetDescription>
                  {selected.code} · {selected.roleClass}
                </SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-6 px-4 pb-4">
                <DetailList
                  items={[
                    { label: 'Type', value: <Badge variant="outline">{selected.roleClass}</Badge> },
                    { label: 'Source', value: selected.custom ? 'Custom role' : 'Preset role' },
                    { label: 'Users with this role', value: String(holders(selected)) },
                    { label: 'Permissions allowed', value: String(selectedSummary.total) },
                  ]}
                />
                {selected.description && <p className="text-sm">{selected.description}</p>}
                {note && <p className="text-muted-foreground text-sm">{note}</p>}
                <section className="flex flex-col gap-2" aria-labelledby="role-scopes">
                  <h2 id="role-scopes" className="text-base">
                    Permissions by scope
                  </h2>
                  <ul className="flex flex-col divide-y text-sm">
                    {RBAC_SCOPES.filter((scope) => selectedSummary.byScope[scope] > 0).map((scope) => (
                      <li key={scope} className="flex items-center justify-between gap-2 py-2">
                        <span className="flex items-center gap-2">
                          <ScopeChip scope={scope} className="size-6" />
                          {RBAC_SCOPE_LABEL[scope]}
                        </span>
                        <span className="text-muted-foreground tabular-nums">
                          {selectedSummary.byScope[scope]}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {selectedSummary.total === 0 && (
                    <p className="text-muted-foreground text-sm">This role has no permissions allowed.</p>
                  )}
                </section>
                <section className="flex flex-col gap-2" aria-labelledby="role-groups">
                  <h2 id="role-groups" className="text-base">
                    Permissions by group
                  </h2>
                  <ul className="flex flex-col divide-y text-sm">
                    {selectedSummary.byGroup.map((entry) => (
                      <li key={entry.group} className="flex items-center justify-between py-2">
                        <span>{entry.group}</span>
                        <span className="text-muted-foreground tabular-nums">{entry.count}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </Card>
  )
}
