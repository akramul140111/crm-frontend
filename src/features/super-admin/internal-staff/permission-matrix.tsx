'use client'

import { LockIcon, RotateCcwIcon, SearchIcon, UsersIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { StatusBadge, type StatusTone } from '@/components/admin/status-badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  ACCESS_HELP,
  ACCESS_LABEL,
  accessOf,
  accessText,
  capabilitiesOf,
  countAccess,
  permissionSections,
  roleIsLocked,
  type AccessLevel,
  type AccessMap,
  type StaffPermission,
} from '@/features/super-admin/internal-staff/permission-model'
import { PermissionRows } from '@/features/super-admin/internal-staff/permission-rows'
import { DEPARTMENT_LABEL, ROLE_LEVEL_LABEL, type StaffRole } from '@/mocks/internal-staff'

const TONE: Record<AccessLevel, StatusTone> = {
  NONE: 'neutral',
  VIEW: 'info',
  PARTIAL: 'warning',
  MANAGE: 'success',
}
/** The short name of each level, for the legend. */
const SHORT: Record<AccessLevel, string> = { NONE: 'None', VIEW: 'Read', PARTIAL: 'Partial', MANAGE: 'Full' }
/** A click on a matrix cell: none, then read, then full, then none; partial goes to full. */
const NEXT: Record<AccessLevel, AccessLevel> = {
  NONE: 'VIEW',
  VIEW: 'MANAGE',
  PARTIAL: 'MANAGE',
  MANAGE: 'NONE',
}

/** The role filter value that shows every role in the matrix. */
export const ALL_ROLES = 'ALL'
const ANY = 'ANY'

export interface PermissionsPanelProps {
  roles: readonly StaffRole[]
  permissions: readonly StaffPermission[]
  /** People in each role, for the role summary. */
  people: Readonly<Record<string, number>>
  /** Only a Super Admin can change permissions. */
  canEdit: boolean
  /** ALL_ROLES for the matrix of every role, or a role id for that role alone. */
  roleId: string
  onRoleChange: (roleId: string) => void
  /** A matrix cell was clicked: one page of one role goes to a level. */
  onSetAccess: (role: StaffRole, featureId: string, featureLabel: string, level: AccessLevel) => void
  /** The switches of one role were changed in its own view. */
  onChangeAccess: (role: StaffRole, next: AccessMap, message: string) => void
  onReset: (role: StaffRole) => void
}

/**
 * Who can open what. A role filter picks the view: every role in one matrix (a row for each sidebar page, a column for
 * each role, click a cell to change it), or one role alone, with a clear choice for each page. A Super Admin can change
 * the permissions; everyone else sees them read only. The Super Admin role itself always has full access.
 */
export function PermissionsPanel(props: PermissionsPanelProps) {
  const { roles, roleId, onRoleChange, canEdit } = props
  const role = roles.find((r) => r.id === roleId)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="permission-role" className="text-muted-foreground text-xs">
            Role
          </label>
          <NativeSelect
            id="permission-role"
            value={role ? role.id : ALL_ROLES}
            onChange={(e) => onRoleChange(e.target.value)}
          >
            <NativeSelectOption value={ALL_ROLES}>All roles (matrix)</NativeSelectOption>
            {roles.map((r) => (
              <NativeSelectOption key={r.id} value={r.id}>
                {r.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <Legend />
      </div>
      {!canEdit && (
        <Alert>
          <LockIcon aria-hidden />
          <AlertDescription>
            Only a Super Admin can change permissions. You can see them here.
          </AlertDescription>
        </Alert>
      )}
      {role ? <RoleView key={role.id} {...props} role={role} /> : <MatrixView {...props} />}
    </div>
  )
}

function Legend() {
  return (
    <ul
      className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 pb-1.5 text-xs"
      aria-label="Legend"
    >
      {(['MANAGE', 'PARTIAL', 'VIEW', 'NONE'] as const).map((level) => (
        <li key={level} className="flex items-center gap-1.5" title={ACCESS_HELP[level]}>
          <StatusBadge tone={TONE[level]}>{SHORT[level]}</StatusBadge>
          {ACCESS_LABEL[level]}
        </li>
      ))}
    </ul>
  )
}

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <InputGroup className="max-w-sm min-w-56 flex-1">
      <InputGroupAddon>
        <SearchIcon aria-hidden />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        aria-label="Search features"
        placeholder="Search features"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </InputGroup>
  )
}

/** The matrix of every role. A cell changes to the next level when clicked: none, view, manage, none. */
function MatrixView({ roles, permissions, canEdit, onRoleChange, onSetAccess }: PermissionsPanelProps) {
  const [search, setSearch] = useState('')
  const [section, setSection] = useState('ALL')
  const accessByRole = useMemo(() => new Map(permissions.map((p) => [p.id, p.access])), [permissions])
  const needle = search.trim().toLowerCase()
  const sections = permissionSections
    .filter((s) => section === 'ALL' || s.id === section)
    .map((s) => ({
      ...s,
      features: s.features.filter((f) => needle === '' || f.label.toLowerCase().includes(needle)),
    }))
    .filter((s) => s.features.length > 0)
  const rowCount = sections.reduce((n, s) => n + s.features.length, 0)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={search} onChange={setSearch} />
        <NativeSelect aria-label="Section" value={section} onChange={(e) => setSection(e.target.value)}>
          <NativeSelectOption value="ALL">All sections</NativeSelectOption>
          {permissionSections.map((s) => (
            <NativeSelectOption key={s.id} value={s.id}>
              {s.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {canEdit && (
          <p className="text-muted-foreground text-xs">
            Click a cell to change it. Open a role to set a whole role.
          </p>
        )}
      </div>
      <div className="rounded-lg border">
        <Table aria-label="Permission matrix">
          <TableHeader>
            <TableRow>
              <TableHead className="bg-muted sticky left-0 z-10 min-w-56">Feature</TableHead>
              <TableHead className="min-w-24">Who can open it</TableHead>
              {roles.map((role) => (
                <TableHead key={role.id} className="min-w-28 align-bottom whitespace-normal">
                  <Button
                    variant="link"
                    className="h-auto p-0 text-left whitespace-normal"
                    onClick={() => onRoleChange(role.id)}
                    aria-label={`Open permissions of ${role.name}`}
                  >
                    {role.name}
                    {roleIsLocked(role.id) && <LockIcon aria-hidden className="size-3" />}
                  </Button>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sections.map((s) => (
              <SectionRows key={s.id} label={s.label} span={roles.length + 2}>
                {s.features.map((feature) => {
                  const allowed = roles.filter((r) => accessOf(accessByRole.get(r.id), feature.id) !== 'NONE')
                  return (
                    <TableRow key={feature.id}>
                      <TableCell className="sticky left-0 z-10 bg-inherit whitespace-normal">
                        {feature.label}
                      </TableCell>
                      <TableCell
                        className="text-muted-foreground tabular-nums"
                        title={allowed.map((r) => r.name).join(', ') || 'Nobody'}
                      >
                        {allowed.length} of {roles.length} roles
                      </TableCell>
                      {roles.map((role) => {
                        const level = accessOf(accessByRole.get(role.id), feature.id)
                        const badge = (
                          <StatusBadge tone={TONE[level]}>
                            {accessText(capabilitiesOf(accessByRole.get(role.id), feature.id))}
                          </StatusBadge>
                        )
                        return (
                          <TableCell key={role.id}>
                            {canEdit && !roleIsLocked(role.id) ? (
                              <button
                                type="button"
                                className="focus-visible:ring-ring/50 rounded-full outline-none focus-visible:ring-3"
                                aria-label={`${role.name}, ${feature.label}: ${ACCESS_LABEL[level]}. Change`}
                                title={`${ACCESS_LABEL[level]}. Click to change to ${ACCESS_LABEL[NEXT[level]].toLowerCase()}. Open the role to set read, write and edit one by one.`}
                                onClick={() => onSetAccess(role, feature.id, feature.label, NEXT[level])}
                              >
                                {badge}
                              </button>
                            ) : (
                              <>
                                <span className="sr-only">{`${role.name}: `}</span>
                                {badge}
                              </>
                            )}
                          </TableCell>
                        )
                      })}
                    </TableRow>
                  )
                })}
              </SectionRows>
            ))}
            {rowCount === 0 && (
              <TableRow>
                <TableCell colSpan={roles.length + 2} className="text-muted-foreground py-8 text-center">
                  No feature matches this search.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

function SectionRows({ label, span, children }: { label: string; span: number; children: React.ReactNode }) {
  return (
    <>
      <TableRow className="bg-accent! hover:bg-accent!">
        <TableCell colSpan={span} className="text-sm font-medium">
          {label}
        </TableCell>
      </TableRow>
      {children}
    </>
  )
}

/** One role alone: what it can read, write and edit, section by section, with a switch for each. */
function RoleView({
  role,
  permissions,
  people,
  canEdit,
  onChangeAccess,
  onReset,
}: PermissionsPanelProps & { role: StaffRole }) {
  const [search, setSearch] = useState('')
  const [show, setShow] = useState<AccessLevel | typeof ANY>(ANY)
  const access = permissions.find((p) => p.id === role.id)?.access ?? {}
  const counts = countAccess(access)
  const locked = roleIsLocked(role.id)
  const editable = canEdit && !locked
  const needle = search.trim().toLowerCase()
  const filtering = needle !== '' || show !== ANY
  const sections = permissionSections
    .map((section) => ({
      section,
      features: section.features.filter(
        (f) =>
          (needle === '' ||
            f.label.toLowerCase().includes(needle) ||
            section.label.toLowerCase().includes(needle)) &&
          (show === ANY || accessOf(access, f.id) === show),
      ),
    }))
    .filter((s) => s.features.length > 0)

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
            <h2 className="text-lg">{role.name}</h2>
            {locked && (
              <Badge variant="secondary">
                <LockIcon aria-hidden data-icon="inline-start" />
                Full access
              </Badge>
            )}
          </CardTitle>
          <CardDescription>{role.responsibilities}</CardDescription>
          {editable && (
            <CardAction>
              <Button variant="outline" onClick={() => onReset(role)}>
                <RotateCcwIcon data-icon="inline-start" aria-hidden />
                Reset to suggested
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span className="text-muted-foreground">
            {DEPARTMENT_LABEL[role.department]} · {ROLE_LEVEL_LABEL[role.level]}
          </span>
          <span className="text-muted-foreground flex items-center gap-1.5">
            <UsersIcon aria-hidden className="size-4" />
            {people[role.id] ?? 0} {(people[role.id] ?? 0) === 1 ? 'person' : 'people'}
          </span>
          <span data-testid="permission-summary">
            Full access to {counts.manage} pages, read only on {counts.view}, partial on {counts.partial}, no
            access to {counts.none}.
          </span>
        </CardContent>
      </Card>
      {locked && (
        <Alert>
          <LockIcon aria-hidden />
          <AlertDescription>
            The Super Admin always has full access, so this cannot be changed. It is what keeps the platform
            manageable.
          </AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={search} onChange={setSearch} />
        <NativeSelect
          aria-label="Show"
          value={show}
          onChange={(e) => setShow(e.target.value as AccessLevel | typeof ANY)}
        >
          <NativeSelectOption value={ANY}>All pages</NativeSelectOption>
          <NativeSelectOption value="MANAGE">Pages with full access</NativeSelectOption>
          <NativeSelectOption value="PARTIAL">Pages with partial access</NativeSelectOption>
          <NativeSelectOption value="VIEW">Pages it can only read</NativeSelectOption>
          <NativeSelectOption value="NONE">Pages with no access</NativeSelectOption>
        </NativeSelect>
      </div>
      {sections.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border py-8 text-center text-sm">No page matches.</p>
      ) : (
        <PermissionRows
          access={access}
          sections={sections}
          expandAll={filtering}
          readOnly={!editable}
          onChange={(next, message) => onChangeAccess(role, next, message)}
        />
      )}
    </div>
  )
}
