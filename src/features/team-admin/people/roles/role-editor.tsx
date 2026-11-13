'use client'

import {
  ArrowLeftIcon,
  BanIcon,
  CheckIcon,
  CopyIcon,
  LockIcon,
  MinusIcon,
  PencilIcon,
  SearchIcon,
  ShieldCheckIcon,
  Trash2Icon,
  UndoIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { EmptyResults } from '@/components/admin/empty-results'
import { FilterSelect } from '@/components/admin/filter-bar'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { ALL } from '@/components/admin/table-state'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import { RoleFormDialog } from '@/features/team-admin/people/roles/role-form-dialog'
import {
  CELL_LABEL,
  CRUD_ACTIONS,
  CRUD_LABEL,
  DATA_SCOPES,
  allowedKeys,
  buildMatrix,
  cellState,
  dataScopeLabel,
  grantEffect,
  isEditableRole,
  mainScope,
  nextCell,
  restrictedKeys,
  type CellState,
  type MatrixRow,
  type Permission,
  isCustomized,
} from '@/features/team-admin/people/roles-model'
import type { TeamRole } from '@/features/team-admin/people/types'
import { peopleCrumbs, type TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { cn } from '@/lib/utils'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { selectPeople } from '@/redux/team-admin/people-slice'
import { grantSet, roleRemoved, roleReset, roleScopeChanged } from '@/redux/team-admin/people-slice'
import { auditLogged } from '@/redux/team-admin/reports-slice'
import { communicationNowIso } from '@/redux/communication/clock'

const CELL_STYLE: Record<CellState, string> = {
  NONE: 'border-dashed border-border text-muted-foreground',
  ALLOW: 'border-success/40 bg-success/10 text-success',
  DENY: 'border-destructive/40 bg-destructive/10 text-destructive',
}

const CELL_ICON = { NONE: MinusIcon, ALLOW: CheckIcon, DENY: BanIcon } as const

/** One permission of one role. A custom role's cell is a button that steps through not allowed, allowed and restricted. */
function Cell({
  permission,
  state,
  editable,
  onChange,
  text,
}: {
  permission: Permission | undefined
  state: CellState
  editable: boolean
  onChange: (next: CellState) => void
  /** A visible label, used in the "More" column where the action is not obvious from the heading. */
  text?: string
}) {
  if (!permission) {
    return (
      <span aria-hidden className="text-muted-foreground/50">
        –
      </span>
    )
  }
  const Icon = CELL_ICON[state]
  const label = `${humanize(permission.resource)}, ${text ?? CRUD_LABEL[permission.action as keyof typeof CRUD_LABEL] ?? humanize(permission.action)}: ${CELL_LABEL[state]}`
  const shape = cn(
    'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium',
    text ? 'px-2' : 'w-9',
    CELL_STYLE[state],
  )
  const body = (
    <>
      <Icon className="size-4" aria-hidden />
      {text}
    </>
  )
  if (!editable) {
    return (
      <span className={cn(shape, 'opacity-80')} role="img" aria-label={label} title={label}>
        {body}
      </span>
    )
  }
  return (
    <button
      type="button"
      aria-label={label}
      title={`${label}. Click to change.`}
      className={cn(shape, 'focus-visible:ring-ring outline-none hover:brightness-95 focus-visible:ring-2')}
      onClick={() => onChange(nextCell(state))}
    >
      {body}
    </button>
  )
}

/** The permission matrix of one role: what it can create, view, change and delete, resource by resource. */
export function RoleEditor({
  role,
  scope,
  onBack,
  onOpenRole,
}: {
  role: TeamRole
  scope: TenantPeople
  onBack: () => void
  onOpenRole: (roleId: string) => void
}) {
  const dispatch = useAppDispatch()
  const editable = isEditableRole(role, scope.tenantId) && scope.can('role:update')
  const holders = scope.users.filter((u) => u.roleId === role.id).length
  const [query, setQuery] = useState('')
  const [module, setModule] = useState(ALL)
  const [renaming, setRenaming] = useState(false)
  const [cloning, setCloning] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [reach, setReach] = useState(() => mainScope(scope.grants, role.id) ?? 'TEAM')
  const [resetting, setResetting] = useState(false)
  const stored = useAppSelector(selectPeople).grants
  const customized = role.isPreset && isCustomized(stored, role.id, scope.tenantId)
  const audit = (action: string, changes: Array<{ field: string; oldValue: unknown; newValue: unknown }>) =>
    dispatch(
      auditLogged({
        tenantId: scope.tenantId,
        action,
        category: 'PERMISSION',
        entityType: 'ROLE',
        entityId: role.id,
        changes,
        byUserId: scope.actorId,
        at: communicationNowIso(),
      }),
    )

  const allowed = useMemo(() => allowedKeys(scope.grants, role.id), [scope.grants, role.id])
  const restricted = useMemo(() => restrictedKeys(scope.grants, role.id), [scope.grants, role.id])
  const held = useMemo(() => new Set([...allowed, ...restricted]), [allowed, restricted])

  const groups = useMemo(() => {
    const matrix = buildMatrix({ grantable: scope.access.permissions, held })
    const needle = query.trim().toLowerCase()
    return matrix
      .filter((g) => module === ALL || g.module === module)
      .map((g) => ({
        ...g,
        rows: g.rows.filter(
          (r) => !needle || r.label.toLowerCase().includes(needle) || g.label.toLowerCase().includes(needle),
        ),
      }))
      .filter((g) => g.rows.length > 0)
  }, [scope.access.permissions, held, query, module])
  const allGroups = useMemo(
    () => buildMatrix({ grantable: scope.access.permissions, held }),
    [scope.access.permissions, held],
  )

  const setCell = (permission: Permission, next: CellState) => {
    if (!scope.access.permissions.has(permission.key)) return
    const before = cellState(scope.grants, role.id, permission.key)
    if (before === next) return
    dispatch(
      grantSet({
        roleId: role.id,
        tenantId: scope.tenantId,
        permissionKey: permission.key,
        effect: grantEffect(next),
        dataScope: reach,
      }),
    )
    audit('ROLE_PERMISSION_CHANGED', [{ field: permission.key, oldValue: before, newValue: next }])
  }

  const renderCell = (permission: Permission | undefined, text?: string) => {
    const state = permission ? cellState(scope.grants, role.id, permission.key) : 'NONE'
    const canGive = permission ? scope.access.permissions.has(permission.key) : false
    // A permission the Team Admin does not hold cannot be handed out, and an untouched one reads as locked.
    if (permission && !canGive && state === 'NONE') {
      return (
        <span
          role="img"
          aria-label={`${humanize(permission.resource)}, ${text ?? CRUD_LABEL[permission.action as keyof typeof CRUD_LABEL] ?? humanize(permission.action)}: not available to your account`}
          title="Your own role does not hold this permission, so you cannot give it."
          className="text-muted-foreground/60 inline-flex h-8 w-9 items-center justify-center"
        >
          <LockIcon className="size-3.5" aria-hidden />
        </span>
      )
    }
    return (
      <Cell
        permission={permission}
        state={state}
        editable={editable && canGive}
        onChange={(next) => permission && setCell(permission, next)}
        text={text}
      />
    )
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <Button variant="ghost" size="sm" className="self-start" onClick={onBack}>
        <ArrowLeftIcon data-icon="inline-start" aria-hidden />
        All roles
      </Button>
      <PageHeader
        title={role.name}
        description={role.description || 'No description yet.'}
        crumbs={[...peopleCrumbs(scope.crm, 'Roles & Permissions'), { label: role.name }]}
        badge={
          <span className="flex flex-wrap items-center gap-2">
            <Badge variant={role.isPreset ? 'secondary' : 'outline'}>
              {role.isPreset ? 'Preset' : 'Custom'}
            </Badge>
            {customized && <Badge variant="outline">Changed for your organization</Badge>}
          </span>
        }
        actions={
          <>
            {customized && editable && (
              <Button variant="outline" onClick={() => setResetting(true)}>
                <UndoIcon data-icon="inline-start" aria-hidden />
                Reset to the original
              </Button>
            )}
            {editable && !role.isPreset && (
              <Button variant="outline" onClick={() => setRenaming(true)}>
                <PencilIcon data-icon="inline-start" aria-hidden />
                Edit details
              </Button>
            )}
            {scope.can('role:create') && (
              <Button variant="outline" onClick={() => setCloning(true)}>
                <CopyIcon data-icon="inline-start" aria-hidden />
                Clone
              </Button>
            )}
            {editable && !role.isPreset && scope.can('role:delete') && (
              <Button variant="outline" disabled={holders > 0} onClick={() => setDeleting(true)}>
                <Trash2Icon data-icon="inline-start" aria-hidden />
                Delete
              </Button>
            )}
          </>
        }
      />

      {role.isPreset ? (
        <Alert>
          <ShieldCheckIcon aria-hidden />
          <AlertDescription>
            {role.name} is a preset role from the platform.{' '}
            {editable
              ? 'You can change what it can do for your organization: the original stays as it is for everyone else, and Reset to the original takes your changes back.'
              : 'You can read what it can do, but you may not change it.'}{' '}
            {holders > 0 &&
              `${holders} ${holders === 1 ? 'person holds' : 'people hold'} this role here, and changes apply to ${holders === 1 ? 'them' : 'all of them'}. `}
            Clone it to keep a copy under another name.
          </AlertDescription>
        </Alert>
      ) : (
        holders > 0 && (
          <Alert>
            <AlertDescription>
              {holders} {holders === 1 ? 'person holds' : 'people hold'} this role. Changes apply to all of
              them. A role that people still hold cannot be deleted.
            </AlertDescription>
          </Alert>
        )
      )}

      <StatGrid>
        <StatCard label="Allowed" value={allowed.size} hint="Permissions this role has" icon={CheckIcon} />
        <StatCard
          label="Restricted"
          value={restricted.size}
          hint="Blocked even if allowed elsewhere"
          icon={BanIcon}
        />
        <StatCard label="People" value={holders} hint="Hold this role today" icon={ShieldCheckIcon} />
        <Card className="gap-0 py-0" data-slot="stat-card">
          <CardContent className="flex flex-col gap-2 p-4">
            <p className="text-muted-foreground text-sm">Reach</p>
            {editable ? (
              <FilterSelect
                label="How far this role reaches"
                value={reach}
                onValueChange={(value) => {
                  setReach(value)
                  dispatch(roleScopeChanged({ roleId: role.id, tenantId: scope.tenantId, dataScope: value }))
                  audit('ROLE_PERMISSION_CHANGED', [{ field: 'reach', oldValue: reach, newValue: value }])
                  notify.info(
                    'Reach updated',
                    'Every allowed permission of this role now reaches ' +
                      dataScopeLabel(value).toLowerCase() +
                      '.',
                  )
                }}
                options={DATA_SCOPES.map((s) => ({ value: s.value, label: s.label }))}
              />
            ) : (
              <p className="text-2xl leading-none font-semibold">
                {dataScopeLabel(mainScope(scope.grants, role.id))}
              </p>
            )}
            <p className="text-muted-foreground text-xs">Whose records the allowed permissions can touch.</p>
          </CardContent>
        </Card>
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle>Permission matrix</CardTitle>
          <CardDescription>
            {editable
              ? 'Click a square to step it through not allowed, allowed and restricted. A restriction always wins.'
              : 'What this role can do. Ask an administrator who can change roles to change it.'}{' '}
            You can give only permissions your own role holds; others show a lock.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <InputGroup className="lg:max-w-xs">
              <InputGroupAddon>
                <SearchIcon aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search permissions"
                placeholder="Search leads, tasks, loans…"
              />
            </InputGroup>
            <FilterSelect
              label="Area"
              value={module}
              onValueChange={setModule}
              allLabel="All areas"
              options={allGroups.map((g) => ({ value: g.module, label: g.label }))}
            />
            <ul
              className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
              aria-label="Legend"
            >
              {(['ALLOW', 'DENY', 'NONE'] as const).map((state) => {
                const Icon = CELL_ICON[state]
                return (
                  <li key={state} className="flex items-center gap-1.5">
                    <span
                      className={cn('grid size-5 place-items-center rounded-md border', CELL_STYLE[state])}
                    >
                      <Icon className="size-3" aria-hidden />
                    </span>
                    {CELL_LABEL[state]}
                  </li>
                )
              })}
            </ul>
          </div>

          {groups.length === 0 ? (
            <EmptyResults
              icon={ShieldCheckIcon}
              title="No permissions match"
              description="Nothing matches the search. Try a different word or area."
              onReset={
                query || module !== ALL
                  ? () => {
                      setQuery('')
                      setModule(ALL)
                    }
                  : undefined
              }
            />
          ) : (
            <div className="flex flex-col gap-6">
              {groups.map((group) => (
                <section key={group.module} aria-labelledby={`area-${group.module}`}>
                  <h2 id={`area-${group.module}`} className="mb-2 text-base">
                    {group.label}
                  </h2>
                  <div className="overflow-x-auto rounded-xl border">
                    <table className="w-full min-w-[680px] table-fixed text-sm">
                      <thead className="bg-muted/50 text-muted-foreground text-xs">
                        <tr>
                          <th scope="col" className="w-[26%] px-3 py-2 text-left font-medium">
                            Resource
                          </th>
                          {CRUD_ACTIONS.map((action) => (
                            <th key={action} scope="col" className="w-20 px-2 py-2 text-center font-medium">
                              {CRUD_LABEL[action]}
                            </th>
                          ))}
                          <th scope="col" className="w-[30%] px-3 py-2 text-left font-medium">
                            More
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {group.rows.map((row: MatrixRow) => (
                          <tr key={row.resource}>
                            <th scope="row" className="px-3 py-2 text-left font-medium">
                              {row.label}
                            </th>
                            {CRUD_ACTIONS.map((action) => (
                              <td key={action} className="px-2 py-2 text-center">
                                {renderCell(row.byAction.get(action))}
                              </td>
                            ))}
                            <td className="px-3 py-2">
                              <div className="flex flex-wrap gap-1.5">
                                {row.more.length === 0 ? (
                                  <span aria-hidden className="text-muted-foreground/50">
                                    –
                                  </span>
                                ) : (
                                  row.more.map((permission) => (
                                    <span key={permission.key}>
                                      {renderCell(permission, humanize(permission.action))}
                                    </span>
                                  ))
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <RoleFormDialog open={renaming} onOpenChange={setRenaming} scope={scope} role={role} />
      <RoleFormDialog
        open={cloning}
        onOpenChange={setCloning}
        scope={scope}
        role={null}
        copyFromId={role.id}
        onCreated={onOpenRole}
      />
      <ConfirmDialog
        open={resetting}
        onOpenChange={setResetting}
        title="Reset this role to the original?"
        description={`Your changes to ${role.name} are taken back, so it can do what the platform gives it again. Nothing changes for any other organization.`}
        confirmLabel="Reset role"
        destructive
        onConfirm={() => {
          dispatch(roleReset({ roleId: role.id, tenantId: scope.tenantId }))
          audit('ROLE_PERMISSION_CHANGED', [{ field: 'reset', oldValue: 'changed', newValue: 'original' }])
          setReach(mainScope(scope.grants, role.id) ?? 'TEAM')
          notify.success('Role reset', `${role.name} is the platform's version again.`)
        }}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this role?"
        description={
          <>
            {role.name} and its permissions will be removed. No one holds it, so nobody is affected. Sample
            data: nothing is saved beyond this tab.
          </>
        }
        confirmLabel="Delete role"
        destructive
        onConfirm={() => {
          dispatch(roleRemoved(role.id))
          notify.success('Role deleted', `${role.name} was deleted in this session only.`)
          onBack()
        }}
      />
    </div>
  )
}
