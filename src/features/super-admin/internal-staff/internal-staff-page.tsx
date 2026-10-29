'use client'

import {
  BriefcaseBusinessIcon,
  CheckCircle2Icon,
  EyeIcon,
  HourglassIcon,
  MailIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  PowerOffIcon,
  ShieldCheckIcon,
  UserCogIcon,
  UserRoundIcon,
  UsersIcon,
  UsersRoundIcon,
} from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { DetailList } from '@/components/admin/detail-list'
import { notify } from '@/components/admin/notify'
import { PageHeader } from '@/components/admin/page-header'
import type { RowAction } from '@/components/admin/row-actions-menu'
import { StatCard, StatGrid } from '@/components/admin/stat-card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FormDialog, type FieldSpec, type FormValues } from '@/features/super-admin/admin-ops/form-dialog'
import { makeBadge, optionsOf, sectionCrumbs } from '@/features/super-admin/admin-ops/helpers'
import { ResourceView } from '@/features/super-admin/admin-ops/resource-view'
import { useCollection } from '@/features/super-admin/admin-ops/use-collection'
import { DetailsSection } from '@/features/super-admin/commercial/shared/details-sheet'
import { formatAgo, formatDate } from '@/features/super-admin/communication/shared/format'
import { CrmBadge } from '@/features/super-admin/crm/crm-badge'
import {
  countAccess,
  roleIsLocked,
  staffPermissions,
  suggestedAccess,
  ACCESS_LABEL,
  SUPER_ADMIN_ROLE_ID,
  withAccess,
  type AccessLevel,
  type AccessMap,
  type StaffPermission,
} from '@/features/super-admin/internal-staff/permission-model'
import { ALL_ROLES, PermissionsPanel } from '@/features/super-admin/internal-staff/permission-matrix'
import {
  RolePermissionsDialog,
  type RoleDraft,
} from '@/features/super-admin/internal-staff/role-permissions-dialog'
import {
  crmRoleName,
  emailTaken,
  fullName,
  membersOf,
  roleFitsTeam,
  teamDeactivationProblem,
  roleNameTaken,
  teamNameTaken,
  userChangeProblem,
} from '@/features/super-admin/internal-staff/staff-rules'
import type { CrmModule } from '@/lib/crm-module'
import {
  DEPARTMENT_LABEL,
  ROLE_LEVEL_LABEL,
  type RoleLevel,
  staffRoles,
  staffTeams,
  staffUsers,
  type Department,
  type StaffRole,
  type StaffTeam,
  type StaffUser,
  type StaffUserStatus,
} from '@/mocks/internal-staff'

const USER_STATUS: Record<StaffUserStatus, string> = {
  ACTIVE: 'Active',
  INVITED: 'Invited',
  SUSPENDED: 'Suspended',
  DEACTIVATED: 'Deactivated',
}
const UserStatusBadge = makeBadge(USER_STATUS, {
  ACTIVE: 'success',
  INVITED: 'info',
  SUSPENDED: 'warning',
  DEACTIVATED: 'neutral',
})
const TEAM_STATUS = { ACTIVE: 'Active', INACTIVE: 'Inactive' } as const
const TeamStatusBadge = makeBadge(TEAM_STATUS, { ACTIVE: 'success', INACTIVE: 'neutral' })
const DEPARTMENT_OPTIONS = optionsOf(DEPARTMENT_LABEL)
const LEVEL_OPTIONS = optionsOf(ROLE_LEVEL_LABEL)
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[\d\s().-]{7,20}$/

/**
 * Users and Team Management for the Super Admin organisation itself: the internal teams (Marketing, Sales, Accounting,
 * Development and others) and the staff in them, each with a job role. This is not the list of CRM users: Loan Officers,
 * Realtors, Team Admins and White Label Admins belong to tenants and are managed in the tenant and partner pages. The
 * data is common to both CRMs. Changes apply to this tab only; no invitation or email is sent.
 */
export function InternalStaffPage({ crm }: { crm: CrmModule }) {
  const users = useCollection<StaffUser>('staff-users', staffUsers)
  const teams = useCollection<StaffTeam>('staff-teams', staffTeams)
  const roles = useCollection<StaffRole>('staff-roles', staffRoles)
  const [userForm, setUserForm] = useState<{ row: StaffUser | null } | null>(null)
  const perms = useCollection<StaffPermission>('staff-permissions', staffPermissions)
  const [roleForm, setRoleForm] = useState(false)
  /** A role whose details are filled in: it is created when its permissions are saved. */
  const [newRole, setNewRole] = useState<(RoleDraft & { responsibilities: string }) | null>(null)
  const [tab, setTab] = useState('users')
  /** The role the Permissions tab shows: ALL_ROLES for the matrix of every role. */
  const [permissionRole, setPermissionRole] = useState(ALL_ROLES)
  const [toReset, setToReset] = useState<StaffRole | null>(null)
  const [teamForm, setTeamForm] = useState<{ row: StaffTeam | null } | null>(null)
  const [toSuspend, setToSuspend] = useState<{ user: StaffUser; status: 'SUSPENDED' | 'DEACTIVATED' } | null>(
    null,
  )
  const teamOf = (id: string) => teams.rows.find((t) => t.id === id)
  const roleOf = (id: string) => roles.rows.find((r) => r.id === id)
  const roleName = (id: string) => roleOf(id)?.name ?? id
  const nameOf = (id: string | null) => {
    const u = users.rows.find((x) => x.id === id)
    return u ? fullName(u) : 'Nobody yet'
  }

  const changeStatus = (user: StaffUser, status: StaffUserStatus, title: string) => {
    const problem = userChangeProblem(users.rows, user.id, { status }, users.actingUserId)
    if (problem) {
      notify.error('Cannot change this account', problem)
      return
    }
    users.patch(user.id, { status })
    notify.success(title, `${fullName(user)} was changed in this session only.`)
  }

  const userFields = (editing: StaffUser | null): FieldSpec[] => [
    {
      name: 'firstName',
      label: 'First name',
      type: 'text',
      required: true,
      validate: (v) => (String(v).trim().length > 40 ? 'Use 40 characters or fewer' : null),
    },
    {
      name: 'lastName',
      label: 'Last name',
      type: 'text',
      required: true,
      validate: (v) => (String(v).trim().length > 40 ? 'Use 40 characters or fewer' : null),
    },
    {
      name: 'email',
      label: 'Work email',
      type: 'text',
      required: true,
      validate: (v) =>
        !EMAIL.test(String(v).trim())
          ? 'Enter a valid email address'
          : emailTaken(users.rows, String(v), editing?.id)
            ? 'Another person already has this email'
            : null,
    },
    {
      name: 'phone',
      label: 'Phone',
      type: 'text',
      validate: (v) =>
        String(v).trim() !== '' && !PHONE.test(String(v).trim())
          ? 'Enter a phone number such as +1-303-555-0100'
          : null,
    },
    {
      name: 'jobTitle',
      label: 'Job title',
      type: 'text',
      required: true,
      validate: (v) => (String(v).trim().length > 60 ? 'Use 60 characters or fewer' : null),
    },
    {
      name: 'teamId',
      label: 'Team',
      type: 'select',
      required: true,
      options: teams.rows
        .filter((t) => t.status === 'ACTIVE' || t.id === editing?.teamId)
        .map((t) => ({ value: t.id, label: `${t.name} (${DEPARTMENT_LABEL[t.department]})` })),
    },
    {
      name: 'roleId',
      label: 'Role',
      type: 'select',
      required: true,
      help: 'A role belongs to one department, so it has to match the team.',
      options: roles.rows.map((r) => ({
        value: r.id,
        label: `${r.name} (${DEPARTMENT_LABEL[r.department]})`,
      })),
      validate: (v, values) => {
        const role = roleOf(String(v))
        const team = teamOf(String(values.teamId))
        if (role && team && !roleFitsTeam(role, team))
          return `${role.name} works in ${DEPARTMENT_LABEL[role.department]}, not in ${team.name}. Choose a ${DEPARTMENT_LABEL[team.department]} role or another team.`
        return null
      },
    },
  ]

  const submitUser = (values: FormValues) => {
    const editing = userForm?.row ?? null
    const common = {
      firstName: String(values.firstName).trim(),
      lastName: String(values.lastName).trim(),
      email: String(values.email).trim().toLowerCase(),
      phone: String(values.phone).trim(),
      jobTitle: String(values.jobTitle).trim(),
      teamId: String(values.teamId),
      roleId: String(values.roleId),
    }
    if (editing) {
      if (common.roleId !== editing.roleId) {
        const problem = userChangeProblem(
          users.rows,
          editing.id,
          { roleId: common.roleId },
          users.actingUserId,
        )
        if (problem) {
          notify.error('Cannot change this role', problem)
          return
        }
      }
      users.patch(editing.id, common)
      // A team head who moves to another team no longer heads the old one.
      if (common.teamId !== editing.teamId) {
        const old = teamOf(editing.teamId)
        if (old?.headUserId === editing.id) teams.patch(old.id, { headUserId: null })
      }
      notify.success('User updated', `${fullName(common)} was saved in this session only.`)
    } else {
      users.add({
        id: users.nextId('staff_user'),
        ...common,
        status: 'INVITED',
        mfaEnabled: false,
        timezone: 'America/New_York',
        lastLoginAt: null,
        createdAt: users.now(),
      })
      notify.success('User added', 'They are invited. No email was sent: this is a prototype.')
    }
  }

  const teamFields = (editing: StaffTeam | null): FieldSpec[] => [
    {
      name: 'name',
      label: 'Team name',
      type: 'text',
      required: true,
      validate: (v) =>
        String(v).trim().length > 60
          ? 'Use 60 characters or fewer'
          : teamNameTaken(teams.rows, String(v), editing?.id)
            ? 'A team with this name already exists'
            : null,
    },
    {
      name: 'department',
      label: 'Department',
      type: 'select',
      required: true,
      options: DEPARTMENT_OPTIONS,
      help: 'Decides which job roles can work in the team.',
      validate: (v) => {
        if (!editing || v === editing.department) return null
        const staff = membersOf(users.rows, editing.id)
        return staff.length > 0
          ? 'This team has members, so its department cannot change. Move them first.'
          : null
      },
    },
    {
      name: 'description',
      label: 'What the team does',
      type: 'textarea',
      required: true,
      validate: (v) => (String(v).trim().length > 160 ? 'Use 160 characters or fewer' : null),
    },
    ...(editing
      ? ([
          {
            name: 'headUserId',
            label: 'Team head',
            type: 'select',
            options: membersOf(users.rows, editing.id)
              .filter((m) => m.status === 'ACTIVE')
              .map((m) => ({ value: m.id, label: `${fullName(m)} (${roleName(m.roleId)})` })),
            help: 'Chosen from the team members.',
          },
        ] as FieldSpec[])
      : []),
  ]

  const roleFields: FieldSpec[] = [
    {
      name: 'name',
      label: 'Role name',
      type: 'text',
      required: true,
      validate: (v) =>
        String(v).trim().length > 60
          ? 'Use 60 characters or fewer'
          : roleNameTaken(roles.rows, String(v))
            ? 'A role with this name already exists'
            : crmRoleName(String(v))
              ? 'This is a CRM role. CRM roles are managed with tenants and partners, not here.'
              : null,
    },
    {
      name: 'department',
      label: 'Department',
      type: 'select',
      required: true,
      options: DEPARTMENT_OPTIONS,
      help: 'People with this role belong to a team of this department.',
    },
    { name: 'level', label: 'Level', type: 'select', required: true, options: LEVEL_OPTIONS },
    {
      name: 'responsibilities',
      label: 'Job responsibilities',
      type: 'textarea',
      required: true,
      validate: (v) => (String(v).trim().length > 160 ? 'Use 160 characters or fewer' : null),
    },
  ]

  const submitRole = (values: FormValues) =>
    setNewRole({
      name: String(values.name).trim(),
      department: String(values.department) as Department,
      level: String(values.level) as RoleLevel,
      responsibilities: String(values.responsibilities).trim(),
    })

  const createRole = (access: AccessMap) => {
    if (!newRole) return
    const id = roles.nextId('staff_role')
    roles.add({ id, ...newRole })
    perms.add({ id, access })
    notify.success('Role created', `${newRole.name} can now be given to people from the Users tab.`)
  }

  /** Only a Super Admin changes permissions. */
  const actingUser = users.rows.find((u) => u.id === users.actingUserId)
  const canEditPermissions = actingUser?.roleId === SUPER_ADMIN_ROLE_ID && actingUser.status === 'ACTIVE'

  const changeAccess = (role: StaffRole, next: AccessMap, message: string) => {
    if (!canEditPermissions || roleIsLocked(role.id)) return
    perms.patch(role.id, { access: next })
    notify.success('Permissions updated', message)
  }

  const setAccess = (role: StaffRole, featureId: string, featureLabel: string, level: AccessLevel) =>
    changeAccess(
      role,
      withAccess(accessOfRole(role.id), featureId, level),
      `${role.name}: ${featureLabel} is now ${ACCESS_LABEL[level].toLowerCase()}. Saved in this session only.`,
    )

  const openRolePermissions = (role: StaffRole) => {
    setPermissionRole(role.id)
    setTab('permissions')
  }

  const accessOfRole = (roleId: string) => perms.rows.find((p) => p.id === roleId)?.access ?? {}

  const submitTeam = (values: FormValues) => {
    const editing = teamForm?.row ?? null
    const common = {
      name: String(values.name).trim(),
      department: String(values.department) as Department,
      description: String(values.description).trim(),
    }
    if (editing) {
      teams.patch(editing.id, { ...common, headUserId: String(values.headUserId ?? '') || null })
      notify.success('Team updated', `${common.name} was saved in this session only.`)
    } else {
      teams.add({
        id: teams.nextId('staff_team'),
        ...common,
        headUserId: null,
        status: 'ACTIVE',
        createdAt: teams.now(),
      })
      notify.success('Team created', 'Add people to it from the Users tab.')
    }
  }

  const activeTeams = teams.rows.filter((t) => t.status === 'ACTIVE').length

  return (
    <div className="flex w-full flex-col gap-6" data-crm={crm}>
      <PageHeader
        title="Users and Team Management"
        description="The internal teams and staff of the Super Admin organisation, and each person's job role. The same list serves both CRMs."
        crumbs={sectionCrumbs(crm, 'Platform & Ecosystem Control', 'Users and Team Management')}
        badge={<CrmBadge crm={crm} />}
      />
      <Alert>
        <BriefcaseBusinessIcon aria-hidden />
        <AlertDescription>
          This is your own organisation&apos;s staff. Loan Officers, Realtors, Team Admins and White Label
          Admins are not managed here: they belong to tenants and partners. Changes apply to this tab only,
          and no invitation is sent.
        </AlertDescription>
      </Alert>
      <StatGrid>
        <StatCard label="Internal users" value={users.rows.length} hint="Every status" icon={UsersIcon} />
        <StatCard
          label="Active"
          value={users.rows.filter((u) => u.status === 'ACTIVE').length}
          hint="Can sign in"
          icon={CheckCircle2Icon}
        />
        <StatCard
          label="Invited or suspended"
          value={users.rows.filter((u) => u.status === 'INVITED' || u.status === 'SUSPENDED').length}
          hint="Not working yet or on hold"
          icon={HourglassIcon}
        />
        <StatCard
          label="Teams"
          value={`${activeTeams} of ${teams.rows.length}`}
          hint="Active teams"
          icon={UsersRoundIcon}
        />
      </StatGrid>

      <Tabs value={tab} onValueChange={setTab} className="gap-4">
        <TabsList>
          <TabsTrigger value="users">
            <UserRoundIcon aria-hidden />
            Users
          </TabsTrigger>
          <TabsTrigger value="teams">
            <UsersRoundIcon aria-hidden />
            Teams
          </TabsTrigger>
          <TabsTrigger value="roles">
            <UserCogIcon aria-hidden />
            Roles
          </TabsTrigger>
          <TabsTrigger value="permissions">
            <ShieldCheckIcon aria-hidden />
            Permissions
          </TabsTrigger>
        </TabsList>

        <TabsContent value="users">
          <ResourceView<StaffUser>
            data={users}
            noun="users"
            caption="Internal users"
            searchLabel="Search users"
            searchPlaceholder="Search by name, email, title, team or role"
            searchText={(u) =>
              `${fullName(u)} ${u.email} ${u.jobTitle} ${teamOf(u.teamId)?.name ?? ''} ${roleName(u.roleId)}`
            }
            rowLabel={(u) => fullName(u)}
            emptyIcon={UsersIcon}
            pageSize={8}
            sortValues={{
              name: (u) => fullName(u),
              team: (u) => teamOf(u.teamId)?.name ?? '',
              role: (u) => roleName(u.roleId),
              status: (u) => u.status,
              login: (u) => (u.lastLoginAt ? Date.parse(u.lastLoginAt) : 0),
            }}
            initialSort={{ columnId: 'team', direction: 'asc' }}
            filters={[
              {
                id: 'team',
                label: 'Team',
                allLabel: 'All teams',
                options: teams.rows.map((t) => ({ value: t.id, label: t.name })),
                predicate: (u, v) => u.teamId === v,
              },
              {
                id: 'role',
                label: 'Role',
                allLabel: 'All roles',
                options: roles.rows.map((r) => ({ value: r.id, label: r.name })),
                predicate: (u, v) => u.roleId === v,
              },
              {
                id: 'status',
                label: 'Status',
                allLabel: 'All statuses',
                options: optionsOf(USER_STATUS),
                predicate: (u, v) => u.status === v,
              },
            ]}
            exportColumns={[
              { header: 'Name', value: (u) => fullName(u) },
              { header: 'Email', value: (u) => u.email },
              { header: 'Team', value: (u) => teamOf(u.teamId)?.name },
              { header: 'Role', value: (u) => roleName(u.roleId) },
              { header: 'Status', value: (u) => u.status },
            ]}
            exportName="internal-users.csv"
            toolbar={
              <Button onClick={() => setUserForm({ row: null })}>
                <PlusIcon data-icon="inline-start" aria-hidden />
                Add user
              </Button>
            }
            columns={(view) => [
              {
                id: 'name',
                header: 'User',
                sortable: true,
                className: 'whitespace-normal',
                cell: (u) => (
                  <div className="flex min-w-0 flex-col">
                    <button
                      type="button"
                      className="text-primary text-left underline-offset-4 hover:underline"
                      onClick={() => view.open(u)}
                    >
                      {fullName(u)}
                      {u.id === users.actingUserId ? ' (you)' : ''}
                    </button>
                    <span className="text-muted-foreground text-xs break-all">{u.email}</span>
                    <span className="text-muted-foreground text-xs md:hidden">{teamOf(u.teamId)?.name}</span>
                  </div>
                ),
              },
              {
                id: 'team',
                header: 'Team',
                sortable: true,
                hideBelow: 'md',
                cell: (u) => teamOf(u.teamId)?.name,
              },
              {
                id: 'role',
                header: 'Role',
                sortable: true,
                className: 'whitespace-normal',
                cell: (u) => roleName(u.roleId),
              },
              {
                id: 'status',
                header: 'Status',
                sortable: true,
                cell: (u) => <UserStatusBadge value={u.status} />,
              },
              {
                id: 'login',
                header: 'Last sign-in',
                sortable: true,
                hideBelow: 'xl',
                cell: (u) => (u.lastLoginAt ? formatAgo(u.lastLoginAt) : 'Never'),
              },
            ]}
            actions={(u, view) => {
              const list: RowAction[] = [
                { label: 'View details', icon: EyeIcon, onSelect: () => view.open(u) },
                {
                  label: 'Edit, change team or role',
                  icon: PencilIcon,
                  onSelect: () => setUserForm({ row: u }),
                },
              ]
              if (u.status === 'INVITED')
                list.push({
                  label: 'Resend invitation (simulated)',
                  icon: MailIcon,
                  onSelect: () =>
                    notify.success(
                      'Invitation resent (simulated)',
                      'No email was sent: this is a prototype.',
                    ),
                })
              if (u.status !== 'ACTIVE')
                list.push({
                  label: u.status === 'INVITED' ? 'Mark as active' : 'Reactivate',
                  icon: PowerIcon,
                  separated: true,
                  onSelect: () => changeStatus(u, 'ACTIVE', 'Account activated'),
                })
              if (u.status === 'ACTIVE')
                list.push({
                  label: 'Suspend',
                  icon: PowerOffIcon,
                  separated: true,
                  onSelect: () => setToSuspend({ user: u, status: 'SUSPENDED' }),
                })
              if (u.status !== 'DEACTIVATED')
                list.push({
                  label: 'Deactivate',
                  icon: PowerOffIcon,
                  destructive: true,
                  onSelect: () => setToSuspend({ user: u, status: 'DEACTIVATED' }),
                })
              return list
            }}
            details={{
              title: (u) => (
                <>
                  <span>{fullName(u)}</span>
                  <UserStatusBadge value={u.status} />
                </>
              ),
              description: (u) => `${roleName(u.roleId)} · ${teamOf(u.teamId)?.name}`,
              body: (u) => {
                const role = roleOf(u.roleId)
                return (
                  <>
                    <DetailList
                      items={[
                        { label: 'Email', value: <span className="break-all">{u.email}</span> },
                        { label: 'Phone', value: u.phone || 'None' },
                        { label: 'Job title', value: u.jobTitle },
                        { label: 'Team', value: teamOf(u.teamId)?.name },
                        { label: 'Role', value: roleName(u.roleId) },
                        { label: 'Account', value: <UserStatusBadge value={u.status} /> },
                        { label: 'Two-step sign-in', value: u.mfaEnabled ? 'On' : 'Off' },
                        { label: 'Time zone', value: u.timezone },
                        { label: 'Joined', value: formatDate(u.createdAt) },
                        { label: 'Last sign-in', value: u.lastLoginAt ? formatAgo(u.lastLoginAt) : 'Never' },
                      ]}
                    />
                    {role && (
                      <DetailsSection title="What this role does">
                        <p className="text-sm">{role.responsibilities}</p>
                        <p className="text-muted-foreground text-xs">
                          {ROLE_LEVEL_LABEL[role.level]} · {DEPARTMENT_LABEL[role.department]}
                        </p>
                      </DetailsSection>
                    )}
                    <DetailsSection title="What this person can open">
                      <p className="text-sm">
                        {(() => {
                          const c = countAccess(accessOfRole(u.roleId))
                          return `Full access to ${c.manage} pages, read only on ${c.view}, partial on ${c.partial}, no access to ${c.none}.`
                        })()}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        Access follows the job role. It is set in the Permissions tab, and the pages do not
                        enforce it yet.
                      </p>
                    </DetailsSection>
                  </>
                )
              },
              footer: (u) => (
                <Button variant="outline" onClick={() => setUserForm({ row: u })}>
                  <PencilIcon data-icon="inline-start" aria-hidden />
                  Edit user
                </Button>
              ),
            }}
          />
        </TabsContent>

        <TabsContent value="teams">
          <ResourceView<StaffTeam>
            data={teams}
            noun="teams"
            caption="Internal teams"
            searchLabel="Search teams"
            searchPlaceholder="Search by team name or description"
            searchText={(t) => `${t.name} ${t.description} ${DEPARTMENT_LABEL[t.department]}`}
            rowLabel={(t) => t.name}
            emptyIcon={UsersRoundIcon}
            sortValues={{
              name: (t) => t.name,
              department: (t) => t.department,
              members: (t) => membersOf(users.rows, t.id).length,
              status: (t) => t.status,
            }}
            initialSort={{ columnId: 'name', direction: 'asc' }}
            filters={[
              {
                id: 'department',
                label: 'Department',
                allLabel: 'All departments',
                options: DEPARTMENT_OPTIONS,
                predicate: (t, v) => t.department === v,
              },
              {
                id: 'status',
                label: 'Status',
                allLabel: 'All statuses',
                options: optionsOf(TEAM_STATUS),
                predicate: (t, v) => t.status === v,
              },
            ]}
            toolbar={
              <Button onClick={() => setTeamForm({ row: null })}>
                <PlusIcon data-icon="inline-start" aria-hidden />
                Create team
              </Button>
            }
            columns={(view) => [
              {
                id: 'name',
                header: 'Team',
                sortable: true,
                className: 'whitespace-normal',
                cell: (t) => (
                  <div className="flex min-w-0 flex-col">
                    <button
                      type="button"
                      className="text-primary text-left underline-offset-4 hover:underline"
                      onClick={() => view.open(t)}
                    >
                      {t.name}
                    </button>
                    <span className="text-muted-foreground line-clamp-1 text-xs">{t.description}</span>
                  </div>
                ),
              },
              {
                id: 'department',
                header: 'Department',
                sortable: true,
                hideBelow: 'md',
                cell: (t) => DEPARTMENT_LABEL[t.department],
              },
              { id: 'head', header: 'Team head', hideBelow: 'lg', cell: (t) => nameOf(t.headUserId) },
              {
                id: 'members',
                header: 'Members',
                sortable: true,
                hideBelow: 'sm',
                className: 'tabular-nums',
                cell: (t) => membersOf(users.rows, t.id).length,
              },
              {
                id: 'status',
                header: 'Status',
                sortable: true,
                cell: (t) => <TeamStatusBadge value={t.status} />,
              },
            ]}
            actions={(t, view) => [
              { label: 'View team', icon: EyeIcon, onSelect: () => view.open(t) },
              { label: 'Edit team', icon: PencilIcon, onSelect: () => setTeamForm({ row: t }) },
              t.status === 'ACTIVE'
                ? {
                    label: 'Deactivate team',
                    icon: PowerOffIcon,
                    separated: true,
                    destructive: true,
                    onSelect: () => {
                      const problem = teamDeactivationProblem(users.rows, t.id)
                      if (problem) notify.error('Cannot deactivate this team', problem)
                      else {
                        teams.patch(t.id, { status: 'INACTIVE' })
                        notify.success('Team deactivated', `${t.name} was changed in this session only.`)
                      }
                    },
                  }
                : {
                    label: 'Activate team',
                    icon: PowerIcon,
                    separated: true,
                    onSelect: () => {
                      teams.patch(t.id, { status: 'ACTIVE' })
                      notify.success('Team activated', `${t.name} was changed in this session only.`)
                    },
                  },
            ]}
            details={{
              title: (t) => (
                <>
                  <span>{t.name}</span>
                  <TeamStatusBadge value={t.status} />
                </>
              ),
              description: (t) => t.description,
              body: (t) => {
                const members = membersOf(users.rows, t.id)
                return (
                  <>
                    <DetailList
                      items={[
                        { label: 'Department', value: DEPARTMENT_LABEL[t.department] },
                        { label: 'Team head', value: nameOf(t.headUserId) },
                        { label: 'Members', value: members.length },
                        { label: 'Created', value: formatDate(t.createdAt) },
                      ]}
                    />
                    <DetailsSection title={`Members (${members.length})`}>
                      {members.length === 0 ? (
                        <p className="text-muted-foreground text-sm">Nobody is in this team yet.</p>
                      ) : (
                        <ul className="flex flex-col gap-2" aria-label="Team members">
                          {members.map((m) => (
                            <li
                              key={m.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                            >
                              <span>
                                {fullName(m)}
                                {t.headUserId === m.id && (
                                  <Badge variant="secondary" className="ml-2">
                                    Head
                                  </Badge>
                                )}
                                <span className="text-muted-foreground block text-xs">
                                  {roleName(m.roleId)}
                                </span>
                              </span>
                              <UserStatusBadge value={m.status} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </DetailsSection>
                    <DetailsSection title="Roles that fit this team">
                      <p className="text-sm">
                        {roles.rows
                          .filter((r) => r.department === t.department)
                          .map((r) => r.name)
                          .join(', ')}
                      </p>
                    </DetailsSection>
                  </>
                )
              },
              footer: (t) => (
                <Button variant="outline" onClick={() => setTeamForm({ row: t })}>
                  <PencilIcon data-icon="inline-start" aria-hidden />
                  Edit team
                </Button>
              ),
            }}
          />
        </TabsContent>

        <TabsContent value="roles">
          <ResourceView<StaffRole>
            data={roles}
            noun="roles"
            caption="Internal job roles"
            searchLabel="Search roles"
            searchPlaceholder="Search by role or responsibility"
            searchText={(r) => `${r.name} ${r.responsibilities} ${DEPARTMENT_LABEL[r.department]}`}
            rowLabel={(r) => r.name}
            emptyIcon={UserCogIcon}
            pageSize={12}
            actions={(r) => [
              {
                label: canEditPermissions && !roleIsLocked(r.id) ? 'Edit permissions' : 'View permissions',
                icon: ShieldCheckIcon,
                onSelect: () => openRolePermissions(r),
              },
            ]}
            toolbar={
              <Button onClick={() => setRoleForm(true)}>
                <PlusIcon data-icon="inline-start" aria-hidden />
                Create role
              </Button>
            }
            sortValues={{
              name: (r) => r.name,
              department: (r) => r.department,
              people: (r) => users.rows.filter((u) => u.roleId === r.id).length,
            }}
            initialSort={{ columnId: 'department', direction: 'asc' }}
            filters={[
              {
                id: 'department',
                label: 'Department',
                allLabel: 'All departments',
                options: DEPARTMENT_OPTIONS,
                predicate: (r, v) => r.department === v,
              },
            ]}
            columns={() => [
              {
                id: 'name',
                header: 'Role',
                sortable: true,
                className: 'whitespace-normal',
                cell: (r) => (
                  <div className="flex min-w-0 flex-col">
                    <span className="font-medium">{r.name}</span>
                    <span className="text-muted-foreground text-xs">{r.responsibilities}</span>
                  </div>
                ),
              },
              {
                id: 'department',
                header: 'Department',
                sortable: true,
                hideBelow: 'sm',
                cell: (r) => DEPARTMENT_LABEL[r.department],
              },
              { id: 'level', header: 'Level', hideBelow: 'md', cell: (r) => ROLE_LEVEL_LABEL[r.level] },
              {
                id: 'people',
                header: 'People',
                sortable: true,
                className: 'tabular-nums',
                cell: (r) => users.rows.filter((u) => u.roleId === r.id).length,
              },
              {
                id: 'access',
                header: 'Access',
                hideBelow: 'lg',
                cell: (r) => {
                  const c = countAccess(accessOfRole(r.id))
                  return `${c.manage} full, ${c.view} read only`
                },
              },
            ]}
          />
        </TabsContent>

        <TabsContent value="permissions">
          <PermissionsPanel
            roles={roles.rows}
            permissions={perms.rows}
            people={Object.fromEntries(
              roles.rows.map((r) => [r.id, users.rows.filter((u) => u.roleId === r.id).length]),
            )}
            canEdit={canEditPermissions}
            roleId={permissionRole}
            onRoleChange={setPermissionRole}
            onSetAccess={setAccess}
            onChangeAccess={(role, next, message) =>
              changeAccess(role, next, `${role.name}: ${message} Saved in this session only.`)
            }
            onReset={setToReset}
          />
        </TabsContent>
      </Tabs>

      <FormDialog
        open={userForm !== null}
        onOpenChange={(o) => !o && setUserForm(null)}
        title={userForm?.row ? `Edit ${fullName(userForm.row)}` : 'Add user'}
        description={
          userForm?.row
            ? 'Change details, team or role. Saved in this session only.'
            : 'Add a member of your own organisation. They are invited; no email is sent.'
        }
        fields={userFields(userForm?.row ?? null)}
        initial={{
          firstName: userForm?.row?.firstName ?? '',
          lastName: userForm?.row?.lastName ?? '',
          email: userForm?.row?.email ?? '',
          phone: userForm?.row?.phone ?? '',
          jobTitle: userForm?.row?.jobTitle ?? '',
          teamId: userForm?.row?.teamId ?? '',
          roleId: userForm?.row?.roleId ?? '',
        }}
        submitLabel={userForm?.row ? 'Save changes' : 'Add user'}
        onSubmit={submitUser}
      />
      <FormDialog
        open={teamForm !== null}
        onOpenChange={(o) => !o && setTeamForm(null)}
        title={teamForm?.row ? `Edit ${teamForm.row.name}` : 'Create team'}
        description="An internal team of your own organisation. Saved in this session only."
        fields={teamFields(teamForm?.row ?? null)}
        initial={{
          name: teamForm?.row?.name ?? '',
          department: teamForm?.row?.department ?? '',
          description: teamForm?.row?.description ?? '',
          headUserId: teamForm?.row?.headUserId ?? '',
        }}
        submitLabel={teamForm?.row ? 'Save team' : 'Create team'}
        onSubmit={submitTeam}
      />
      <FormDialog
        open={roleForm}
        onOpenChange={setRoleForm}
        title="Create role"
        description="A job role of your own organisation, such as Sales Manager. Not a CRM role. Next you set what the role can open."
        fields={roleFields}
        initial={{ name: '', department: '', level: '', responsibilities: '' }}
        submitLabel="Next: set permissions"
        onSubmit={submitRole}
      />
      {newRole && (
        <RolePermissionsDialog
          open
          onOpenChange={(o) => !o && setNewRole(null)}
          role={newRole}
          roles={roles.rows}
          permissions={perms.rows}
          onSave={createRole}
        />
      )}
      <ConfirmDialog
        open={toReset !== null}
        onOpenChange={(o) => !o && setToReset(null)}
        title={`Reset ${toReset?.name ?? 'this role'} to the suggested access?`}
        description="Every page of this role goes back to the access suggested for its department and level. Your changes to this role are lost."
        confirmLabel="Reset"
        destructive
        onConfirm={() =>
          toReset &&
          changeAccess(toReset, suggestedAccess(toReset), `${toReset.name} is back to the suggested access.`)
        }
      />
      <ConfirmDialog
        open={toSuspend !== null}
        onOpenChange={(o) => !o && setToSuspend(null)}
        title={`${toSuspend?.status === 'DEACTIVATED' ? 'Deactivate' : 'Suspend'} ${toSuspend ? fullName(toSuspend.user) : 'this user'}?`}
        description="They would not be able to sign in. In this prototype only this tab changes."
        confirmLabel={toSuspend?.status === 'DEACTIVATED' ? 'Deactivate' : 'Suspend'}
        destructive
        onConfirm={() =>
          toSuspend &&
          changeStatus(
            toSuspend.user,
            toSuspend.status,
            toSuspend.status === 'DEACTIVATED' ? 'Account deactivated' : 'Account suspended',
          )
        }
      />
    </div>
  )
}
