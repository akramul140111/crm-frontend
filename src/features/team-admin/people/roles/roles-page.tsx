'use client'

import {
  CopyIcon,
  EyeIcon,
  PencilIcon,
  PlusIcon,
  ShieldCheckIcon,
  ShieldIcon,
  UsersIcon,
  WrenchIcon,
} from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/admin/data-table'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterBar, FilterSelect } from '@/components/admin/filter-bar'
import { PageHeader } from '@/components/admin/page-header'
import { RowActionsMenu, type RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { TablePagination } from '@/components/admin/table-pagination'
import { ALL } from '@/components/admin/table-state'
import { useTableState } from '@/components/admin/use-table-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { RoleEditor } from '@/features/team-admin/people/roles/role-editor'
import { RoleFormDialog } from '@/features/team-admin/people/roles/role-form-dialog'
import {
  allowedKeys,
  dataScopeLabel,
  isCustomized,
  isEditableRole,
  mainScope,
} from '@/features/team-admin/people/roles-model'
import type { TeamRole } from '@/features/team-admin/people/types'
import {
  peopleCrumbs,
  useTenantPeople,
  type TenantPeople,
} from '@/features/team-admin/people/use-tenant-people'
import { CRM_MODULES, type CrmModule } from '@/lib/crm-module'
import { useAppSelector } from '@/redux/hooks'
import { selectPeople } from '@/redux/team-admin/people-slice'

const PAGE_SIZE = 10

type Filters = { crm: string; kind: string }

const filterPredicates = {
  crm: (role: TeamRole, value: string) => role.verticals.includes(value as CrmModule),
  kind: (role: TeamRole, value: string) => (value === 'PRESET' ? role.isPreset : !role.isPreset),
}

/** The roles the organization can give, what each can do, and a matrix to change the ones it made itself. */
export function RolesPage() {
  const scope = useTenantPeople()
  if (!scope) return <ComingSoonSkeleton />
  return <RolesView scope={scope} />
}

function RolesView({ scope }: { scope: TenantPeople }) {
  const { roles, users, grants } = scope
  // A link such as ?role=role_loan_officer opens that role, as the Roles & Permissions tab of a user does.
  const asked = useSearchParams().get('role')
  const [openId, setOpenId] = useState<string | null>(asked)
  const stored = useAppSelector(selectPeople).grants
  const [creating, setCreating] = useState<{ copyFromId?: string } | null>(null)
  const initialFilters = useMemo<Filters>(() => ({ crm: scope.crm, kind: ALL }), [scope.crm])

  const holders = (role: TeamRole) => users.filter((u) => u.roleId === role.id).length
  const permissionCount = (role: TeamRole) => allowedKeys(grants, role.id).size

  const sortValues = useMemo(
    () => ({
      name: (r: TeamRole) => r.name,
      kind: (r: TeamRole) => (r.isPreset ? 'Preset' : 'Custom'),
      users: (r: TeamRole) => users.filter((u) => u.roleId === r.id).length,
      permissions: (r: TeamRole) => allowedKeys(grants, r.id).size,
    }),
    [users, grants],
  )

  const table = useTableState({
    rows: roles,
    searchText: (r) => `${r.name} ${r.description}`,
    filterPredicates,
    initialFilters,
    sortValues,
    initialSort: { columnId: 'name', direction: 'asc' },
    pageSize: PAGE_SIZE,
  })

  const open = roles.find((r) => r.id === openId) ?? null
  if (open) {
    return (
      <RoleEditor
        key={open.id}
        role={open}
        scope={scope}
        onBack={() => setOpenId(null)}
        onOpenRole={(id) => setOpenId(id)}
      />
    )
  }

  const custom = roles.filter((r) => !r.isPreset).length
  const canCreate = scope.can('role:create')

  const columns: Column<TeamRole>[] = [
    {
      id: 'name',
      header: 'Role',
      sortable: true,
      className: 'whitespace-normal',
      cell: (role) => (
        <button type="button" className="flex min-w-0 flex-col text-left" onClick={() => setOpenId(role.id)}>
          <span className="text-primary font-medium underline-offset-4 hover:underline">{role.name}</span>
          {role.description && (
            <span className="text-muted-foreground line-clamp-1 max-w-md text-xs">{role.description}</span>
          )}
        </button>
      ),
    },
    {
      id: 'kind',
      header: 'Type',
      sortable: true,
      hideBelow: 'sm',
      cell: (role) => (
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge variant={role.isPreset ? 'secondary' : 'outline'}>
            {role.isPreset ? 'Preset' : 'Custom'}
          </Badge>
          {role.isPreset && isCustomized(stored, role.id, scope.tenantId) && (
            <Badge variant="outline">Changed</Badge>
          )}
        </span>
      ),
    },
    {
      id: 'crms',
      header: 'Works in',
      hideBelow: 'lg',
      cell: (role) => (
        <div className="flex flex-wrap gap-1">
          {role.verticals.map((crm) => (
            <Badge key={crm} variant="outline">
              {crmOption(crm).label}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      id: 'users',
      header: 'People',
      sortable: true,
      className: 'tabular-nums',
      cell: (role) => holders(role),
    },
    {
      id: 'permissions',
      header: 'Permissions',
      sortable: true,
      hideBelow: 'md',
      className: 'tabular-nums',
      cell: (role) => permissionCount(role),
    },
    {
      id: 'reach',
      header: 'Reach',
      hideBelow: 'xl',
      className: 'text-muted-foreground',
      cell: (role) => dataScopeLabel(mainScope(grants, role.id)),
    },
    {
      id: 'actions',
      header: 'Action',
      srOnlyHeader: true,
      className: 'w-20 text-center',
      cell: (role) => {
        const editable = isEditableRole(role, scope.tenantId) && scope.can('role:update')
        const actions: RowAction[] = [
          {
            label: editable ? 'Edit permissions' : 'View permissions',
            icon: editable ? PencilIcon : EyeIcon,
            onSelect: () => setOpenId(role.id),
          },
        ]
        if (canCreate) {
          actions.push({
            label: 'Clone',
            icon: CopyIcon,
            onSelect: () => setCreating({ copyFromId: role.id }),
          })
        }
        return <RowActionsMenu label={role.name} actions={actions} />
      },
    },
  ]

  const { result } = table

  return (
    <div className="flex w-full flex-col gap-6" data-crm={scope.crm}>
      <PageHeader
        title="Roles & Permissions"
        description="What each role can create, view, change and delete. Open any role to change what it can do: a preset from the platform is changed for your organization only. Or make your own role and choose exactly what it can do."
        crumbs={peopleCrumbs(scope.crm, 'Roles & Permissions')}
        badge={<Badge variant="secondary">{crmOption(scope.crm).label}</Badge>}
        actions={
          canCreate && (
            <Button onClick={() => setCreating({})}>
              <PlusIcon data-icon="inline-start" aria-hidden />
              Create role
            </Button>
          )
        }
      />

      <StatGrid>
        <StatCard label="Roles" value={roles.length} hint="Presets and your own" icon={ShieldIcon} />
        <StatCard
          label="Preset roles"
          value={roles.length - custom}
          hint="Ship with the product"
          icon={ShieldCheckIcon}
        />
        <StatCard label="Custom roles" value={custom} hint="Made for your account" icon={WrenchIcon} />
        <StatCard
          label="People with a role"
          value={users.filter((u) => u.status !== 'DEACTIVATED').length}
          hint="Active, invited or suspended"
          icon={UsersIcon}
        />
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>All roles</CardTitle>
          <CardDescription>
            Open a role to see its permission matrix and change it. A preset you change is changed for your
            organization only, and can be reset to the original; clone any role to keep a copy.
          </CardDescription>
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
              label="Works in"
              value={table.filters.crm}
              onValueChange={(v) => table.setFilter('crm', v)}
              allLabel="Both CRMs"
              options={CRM_MODULES.filter((crm) => scope.access.crms.includes(crm)).map((crm) => ({
                value: crm,
                label: crmOption(crm).label,
              }))}
            />
            <FilterSelect
              label="Type"
              value={table.filters.kind}
              onValueChange={(v) => table.setFilter('kind', v)}
              allLabel="All types"
              options={[
                { value: 'PRESET', label: 'Preset' },
                { value: 'CUSTOM', label: 'Custom' },
              ]}
            />
          </FilterBar>
          <DataTable
            rows={result.rows}
            columns={columns}
            getRowId={(role) => role.id}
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
      </Card>

      <RoleFormDialog
        open={creating !== null}
        onOpenChange={(next) => !next && setCreating(null)}
        scope={scope}
        role={null}
        copyFromId={creating?.copyFromId}
        onCreated={(id) => setOpenId(id)}
      />
    </div>
  )
}
