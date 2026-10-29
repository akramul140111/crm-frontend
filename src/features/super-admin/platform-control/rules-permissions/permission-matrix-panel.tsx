'use client'

import { Fragment, useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { groupScopeLabel } from '@/features/super-admin/platform-control/rules-permissions/permission-groups-panel'
import {
  allowedScopes,
  groupInCrm,
  pendingChanges,
  pendingKey,
  permissionGroups,
  scopeAt,
} from '@/features/super-admin/platform-control/rules-permissions/rbac-model'
import { ScopeChip, ScopeLegend } from '@/features/super-admin/platform-control/rules-permissions/scope-chip'
import type { CrmModule } from '@/lib/crm-module'
import { cn } from '@/lib/utils'
import {
  PERMANENTLY_DENIED_KEYS,
  RBAC_ROLE_CLASSES,
  RBAC_SCOPE_LABEL,
  type RbacPermission,
  type RbacRole,
  type RbacScope,
} from '@/mocks/platform-control/rbac-matrix'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import {
  permissionsChanged,
  selectMatrix,
  selectRoles,
} from '@/redux/platform-control/rules-permissions-slice'

const ALL_ROLES = 'all'
const ALL_CRMS = 'all'

const CRM_OPTIONS = [
  { value: 'mortgage', label: 'Mortgage CRM groups' },
  { value: 'realtor', label: 'Realtor CRM groups' },
  { value: ALL_CRMS, label: 'All groups' },
]

const ROLE_CLASS_OPTIONS = [
  { value: ALL_ROLES, label: 'All roles' },
  ...RBAC_ROLE_CLASSES.map((roleClass) => ({ value: roleClass, label: roleClass })),
]

const NONE = 'none'

/**
 * Roles against the permissions of one group. Each cell is the scope at which a role holds a permission. Choosing
 * a scope stages a change; nothing is applied until "Apply" is confirmed. Applying updates the sample data on
 * these pages only: it does not change what anyone can really do, which the server decides.
 */
export function PermissionMatrixPanel({ crm }: { crm: CrmModule }) {
  const dispatch = useAppDispatch()
  const matrix = useAppSelector(selectMatrix)
  const roles = useAppSelector(selectRoles)
  const [crmView, setCrmView] = useState<string>(crm)
  const [group, setGroup] = useState('Platform')
  const [roleClass, setRoleClass] = useState(ALL_ROLES)
  const [pending, setPending] = useState<Record<string, RbacScope | null>>({})
  const [confirming, setConfirming] = useState(false)

  const groups = useMemo(
    () => permissionGroups.filter((g) => crmView === ALL_CRMS || groupInCrm(g.group, crmView as CrmModule)),
    [crmView],
  )
  const groupOptions = useMemo(() => groups.map((g) => ({ value: g.group, label: g.group })), [groups])
  const shownGroup = groups.find((g) => g.group === group) ?? groups[0]
  const roleList = useMemo(
    () => roles.filter((role) => roleClass === ALL_ROLES || role.roleClass === roleClass),
    [roles, roleClass],
  )
  const changes = useMemo(() => pendingChanges(pending, matrix, roles), [pending, matrix, roles])
  const changedRoles = new Set(changes.map((change) => change.roleCode)).size

  const currentScope = (permission: RbacPermission, role: RbacRole): RbacScope | null => {
    const key = pendingKey(permission.key, role.code)
    return key in pending ? pending[key] : scopeAt(matrix, permission.key, role.code, roles)
  }

  const choose = (permission: RbacPermission, role: RbacRole, value: string) => {
    const scope = value === NONE ? null : (value as RbacScope)
    setPending((current) => ({ ...current, [pendingKey(permission.key, role.code)]: scope }))
  }

  const apply = () => {
    dispatch(permissionsChanged(changes))
    setPending({})
    notify.success(
      'Permissions updated',
      `${changes.length} permission ${changes.length === 1 ? 'change was' : 'changes were'} applied to sample data in this session only.`,
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Permission matrix</CardTitle>
        <CardDescription>
          Choose a group of permissions and, if you like, a kind of role. Each cell is the scope at which that
          role holds the permission; an empty cell is no access.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Alert>
          <AlertTitle>Sample data, not real enforcement</AlertTitle>
          <AlertDescription>
            Changes made here update this page’s sample data only. They do not change what any real user can
            do: that is decided on the server, and no access check is weakened. Four permissions are denied to
            every role and cannot be changed ({PERMANENTLY_DENIED_KEYS.join(', ')}). External roles can only
            hold the Linked or Self scope.
          </AlertDescription>
        </Alert>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <FilterSelect
            label="CRM view"
            value={crmView}
            onValueChange={(value) => {
              setCrmView(value)
              setGroup(
                permissionGroups.find((g) => value === ALL_CRMS || groupInCrm(g.group, value as CrmModule))
                  ?.group ?? group,
              )
            }}
            options={CRM_OPTIONS}
          />
          <FilterSelect
            label="Permission group"
            value={shownGroup.group}
            onValueChange={setGroup}
            options={groupOptions}
          />
          <FilterSelect
            label="Role type"
            value={roleClass}
            onValueChange={setRoleClass}
            options={ROLE_CLASS_OPTIONS}
          />
          <Badge variant={shownGroup.scope === 'SHARED' ? 'outline' : 'secondary'}>
            {groupScopeLabel(shownGroup.scope)}
          </Badge>
        </div>
        <ScopeLegend />

        <Table data-slot="permission-matrix">
          <TableCaption className="sr-only">
            Permissions of the {shownGroup.group} group by role, with the scope each role holds
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead className="bg-background sticky left-0 z-10 min-w-64">Permission</TableHead>
              {roleList.map((role) => (
                <TableHead key={role.code} className="text-center">
                  <span title={role.name} aria-label={role.name}>
                    {role.code}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shownGroup.permissions.map((permission) => (
              <TableRow key={permission.key}>
                <TableCell className="bg-background sticky left-0 z-10 whitespace-normal">
                  <div className="flex flex-col">
                    <span className="font-medium">{permission.description}</span>
                    <span className="text-muted-foreground text-xs">{permission.key}</span>
                  </div>
                </TableCell>
                {roleList.map((role) => {
                  const scope = currentScope(permission, role)
                  const options = allowedScopes(role, permission)
                  const staged =
                    pendingKey(permission.key, role.code) in pending &&
                    scope !== scopeAt(matrix, permission.key, role.code, roles)
                  const state = scope ? `${RBAC_SCOPE_LABEL[scope]} scope` : 'no access'
                  if (options.length === 0) {
                    return (
                      <TableCell key={role.code} className="text-center">
                        <span
                          role="img"
                          aria-label={`${permission.description} for ${role.name}: denied to every role, cannot be changed`}
                          title="Denied to every role"
                          className="border-destructive/40 text-destructive inline-grid size-7 place-items-center rounded-md border border-dashed text-xs line-through"
                        >
                          ·
                        </span>
                      </TableCell>
                    )
                  }
                  return (
                    <TableCell key={role.code} className="text-center">
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          aria-label={`${permission.description} for ${role.name}: ${state}`}
                          title={`${role.name}: ${state}`}
                          className={cn(
                            'focus-visible:ring-ring/50 rounded-md outline-none focus-visible:ring-3',
                            staged && 'ring-sidebar-primary ring-2',
                          )}
                        >
                          <ScopeChip scope={scope} />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="center" className="min-w-44">
                          <DropdownMenuRadioGroup
                            value={scope ?? NONE}
                            onValueChange={(value) => choose(permission, role, value as string)}
                          >
                            <DropdownMenuRadioItem value={NONE} closeOnClick>
                              No access
                            </DropdownMenuRadioItem>
                            {options.map((option) => (
                              <DropdownMenuRadioItem key={option} value={option} closeOnClick>
                                {option} · {RBAC_SCOPE_LABEL[option]}
                              </DropdownMenuRadioItem>
                            ))}
                          </DropdownMenuRadioGroup>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <div
          className="bg-muted/50 flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
          aria-live="polite"
        >
          <p className="text-sm">
            {changes.length === 0 ? (
              'No changes waiting. Choose a scope in a cell to change what a role holds.'
            ) : (
              <Fragment>
                <strong>{changes.length}</strong> {changes.length === 1 ? 'change' : 'changes'} waiting for{' '}
                {changedRoles} {changedRoles === 1 ? 'role' : 'roles'}.
              </Fragment>
            )}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={Object.keys(pending).length === 0}
              onClick={() => setPending({})}
            >
              Discard
            </Button>
            <Button size="sm" disabled={changes.length === 0} onClick={() => setConfirming(true)}>
              Apply changes
            </Button>
          </div>
        </div>
      </CardContent>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Apply these permission changes?"
        description={
          <>
            {changes.length} permission {changes.length === 1 ? 'change' : 'changes'} for {changedRoles}{' '}
            {changedRoles === 1 ? 'role' : 'roles'} will be applied to the sample data. Real permissions are
            not changed.
          </>
        }
        confirmLabel="Apply changes"
        onConfirm={apply}
      />
    </Card>
  )
}
