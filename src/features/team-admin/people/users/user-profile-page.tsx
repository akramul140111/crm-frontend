'use client'

import {
  ActivityIcon,
  ArrowLeftIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  MailIcon,
  PauseCircleIcon,
  PencilIcon,
  PhoneIcon,
  RotateCcwIcon,
  SendIcon,
  ShieldCheckIcon,
  TargetIcon,
  UserSearchIcon,
  UserXIcon,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { EmptyResults } from '@/components/admin/empty-results'
import { buttonVariants, Button } from '@/components/ui/button'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { formatAgo, formatDate } from '@/features/super-admin/platform-control/shared/format'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { LICENSE_LABEL, fullName, teamPathOf, userInitials } from '@/features/team-admin/people/people-data'
import { UserStatusBadge } from '@/features/team-admin/people/people-ui'
import { nameOfRole } from '@/features/team-admin/people/roles-model'
import type { TeamUser } from '@/features/team-admin/people/types'
import { EditUserDialog } from '@/features/team-admin/people/user-forms'
import { useTenantPeople, type TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { UserProfileAccess } from '@/features/team-admin/people/users/user-profile-access'
import { UserProfileActivity } from '@/features/team-admin/people/users/user-profile-activity'
import { UserProfileLeads } from '@/features/team-admin/people/users/user-profile-leads'
import { UserProfileOverview } from '@/features/team-admin/people/users/user-profile-overview'
import { computeUserProfile } from '@/features/team-admin/people/users/user-profile-data'
import { useUserActions } from '@/features/team-admin/people/users/use-user-actions'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { makeStageLookup } from '@/features/team-admin/leads-crm/stage-lookup'
import { useAppSelector } from '@/redux/hooks'
import { selectPipelines } from '@/redux/pipeline-builder/pipeline-builder-slice'
import { selectAttendanceState } from '@/redux/team-admin/attendance-slice'
import { selectTasksState } from '@/redux/team-admin/tasks-slice'

/**
 * One user's own page: who they are, how they are doing (leads, deals, response time, workload), what they have done
 * lately, the leads they own, and what their role lets them do. The panel on the right says where they sit and holds the
 * actions an admin takes on an account. It reads the signed-in organization's records only: a user of another
 * organization, or one that does not exist, is "not found".
 */
export function UserProfilePage({ userId }: { userId: string }) {
  const scope = useTenantPeople()
  if (!scope) return <ComingSoonSkeleton />
  const user = scope.users.find((u) => u.id === userId)
  if (!user) return <UserNotFound scope={scope} />
  return <UserProfileView scope={scope} user={user} />
}

function UserNotFound({ scope }: { scope: TenantPeople }) {
  return (
    <div className="flex w-full flex-col gap-6" data-crm={scope.crm}>
      <EmptyResults
        icon={UserSearchIcon}
        title="User not found"
        description="This user does not exist, or does not belong to your organization."
        action={
          <Link
            href={crmPath(scope.crm, '/team-admin/users')}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Back to users
          </Link>
        }
      />
    </div>
  )
}

const TABS: ReadonlyArray<{ value: string; label: string; icon: LucideIcon }> = [
  { value: 'overview', label: 'Overview & KPIs', icon: LayoutDashboardIcon },
  { value: 'activity', label: 'Activity Logs', icon: ActivityIcon },
  { value: 'leads', label: 'Pipeline Leads', icon: TargetIcon },
  { value: 'access', label: 'Roles & Permissions', icon: ShieldCheckIcon },
]

function UserProfileView({ scope, user }: { scope: TenantPeople; user: TeamUser }) {
  const [editing, setEditing] = useState(false)
  const userActions = useUserActions(scope)
  const tasks = useAppSelector(selectTasksState).tasks
  const attendanceRecords = useAppSelector(selectAttendanceState).records
  const pipelines = useAppSelector((s) => selectPipelines(s, scope.crm))
  const profile = useMemo(
    () =>
      computeUserProfile(user.id, scope.tenantId, scope.crm, undefined, {
        tasks,
        attendanceRecords,
        stageName: makeStageLookup(pipelines).stageName,
      }),
    [user.id, scope.tenantId, scope.crm, tasks, attendanceRecords, pipelines],
  )
  const role = scope.roles.find((r) => r.id === user.roleId)
  const roleName = nameOfRole(scope.roles, user.roleId)
  const canUpdate = scope.can('user:update')
  const nameOf = useMemo(
    () => (id: string | null) => {
      const person = scope.users.find((u) => u.id === id)
      return person ? fullName(person) : id ? 'Former member' : 'Unassigned'
    },
    [scope.users],
  )

  return (
    <div className="flex w-full flex-col gap-4" data-crm={scope.crm}>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={crmPath(scope.crm, '/team-admin/dashboard')} />}>
              Team Admin
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>Users &amp; Teams</BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href={crmPath(scope.crm, '/team-admin/users')} />}>
              Users
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{fullName(user)}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card data-slot="user-header">
            <CardContent className="flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center sm:gap-x-5">
              <Avatar className="size-16">
                <AvatarFallback className="bg-primary/10 text-primary text-xl font-semibold">
                  {userInitials(user)}
                </AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h1>{fullName(user)}</h1>
                  <Badge variant="secondary">{roleName}</Badge>
                  <UserStatusBadge status={user.status} />
                </div>
                <ul className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <li className="flex min-w-0 items-center gap-1.5 break-all">
                    <MailIcon className="size-4 shrink-0" aria-hidden />
                    {user.email}
                  </li>
                  {user.phone && (
                    <li className="flex items-center gap-1.5">
                      <PhoneIcon className="size-4" aria-hidden />
                      {user.phone}
                    </li>
                  )}
                  <li>Last sign-in: {user.lastLoginAt ? formatAgo(user.lastLoginAt) : 'Never'}</li>
                </ul>
              </div>
              {canUpdate && (
                <Button variant="outline" onClick={() => setEditing(true)}>
                  <PencilIcon data-icon="inline-start" aria-hidden />
                  Edit member
                </Button>
              )}
            </CardContent>
          </Card>

          <Tabs defaultValue="overview" className="gap-6">
            <TabsList aria-label="User sections">
              {TABS.map((tab) => (
                <TabsTrigger key={tab.value} value={tab.value}>
                  <tab.icon aria-hidden />
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="overview">
              <UserProfileOverview profile={profile} crm={scope.crm} nameOf={nameOf} />
            </TabsContent>
            <TabsContent value="activity">
              <UserProfileActivity activity={profile.activity} />
            </TabsContent>
            <TabsContent value="leads">
              <UserProfileLeads
                leads={profile.leads}
                crmLabel={crmOption(scope.crm).label}
                scope={profile.leadsScope}
                nameOf={nameOf}
              />
            </TabsContent>
            <TabsContent value="access">
              <UserProfileAccess
                scope={scope}
                user={user}
                role={role}
                onChangeRole={canUpdate ? () => setEditing(true) : undefined}
              />
            </TabsContent>
          </Tabs>
        </div>

        <MembershipPanel scope={scope} user={user} actions={userActions} />
      </div>

      <EditUserDialog user={editing ? user : null} onOpenChange={(open) => setEditing(open)} scope={scope} />
      {userActions.dialogs}
    </div>
  )
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm font-medium break-words">{children}</dd>
    </div>
  )
}

function MembershipPanel({
  scope,
  user,
  actions,
}: {
  scope: TenantPeople
  user: TeamUser
  actions: ReturnType<typeof useUserActions>
}) {
  const manager = scope.users.find((u) => u.id === user.managerUserId)
  const otherTeams = scope.memberships
    .filter((m) => m.userId === user.id && m.teamId !== user.primaryTeamId)
    .map((m) => scope.teams.find((t) => t.id === m.teamId)?.name)
    .filter((name): name is string => Boolean(name))
  const canUpdate = scope.can('user:update')
  const invitation = scope.invitations.find((i) => i.userId === user.id && i.status === 'SENT')

  const items: Array<{
    key: string
    label: string
    icon: LucideIcon
    destructive?: boolean
    onClick: () => void
    disabled?: boolean
  }> = []
  if (scope.can('user:create') && user.status === 'INVITED' && invitation) {
    items.push({
      key: 'resend',
      label: 'Resend invitation',
      icon: SendIcon,
      onClick: () => actions.resendInvitation(user),
    })
  }
  if (canUpdate && user.status === 'ACTIVE') {
    items.push({
      key: 'suspend',
      label: 'Suspend user',
      icon: PauseCircleIcon,
      onClick: () => actions.requestStatus(user, 'SUSPENDED'),
    })
  }
  if (canUpdate && (user.status === 'SUSPENDED' || user.status === 'DEACTIVATED')) {
    items.push({
      key: 'reactivate',
      label: 'Reactivate user',
      icon: RotateCcwIcon,
      onClick: () => actions.requestStatus(user, 'ACTIVE'),
    })
  }
  if (canUpdate && user.status !== 'DEACTIVATED' && user.status !== 'INVITED') {
    items.push({
      key: 'mfa',
      label: user.mfaEnabled ? 'Reset MFA token' : 'MFA is not set up',
      icon: KeyRoundIcon,
      disabled: !user.mfaEnabled,
      onClick: () => actions.requestMfaReset(user),
    })
  }
  if (scope.can('user:delete') && user.status !== 'DEACTIVATED') {
    items.push({
      key: 'deactivate',
      label: 'Deactivate user account',
      icon: UserXIcon,
      destructive: true,
      onClick: () => actions.requestStatus(user, 'DEACTIVATED'),
    })
  }

  return (
    <Card data-slot="membership-panel" className="lg:sticky lg:top-4">
      <CardContent className="flex flex-col gap-5 p-5">
        <h2 className="text-lg">Membership metadata</h2>
        <dl className="flex flex-col gap-4">
          <Meta label="Team assignment">
            {teamPathOf(scope.teams, user.primaryTeamId) ?? 'Not in a team'}
            {otherTeams.length > 0 && (
              <span className="mt-1.5 flex flex-wrap gap-1.5">
                {otherTeams.map((name) => (
                  <Badge key={name} variant="outline">
                    Also in {name}
                  </Badge>
                ))}
              </span>
            )}
          </Meta>
          <Meta label="Reporting manager">
            {manager ? `${fullName(manager)} (${nameOfRole(scope.roles, manager.roleId)})` : 'No manager'}
          </Meta>
          <Meta label="License type">
            {LICENSE_LABEL[user.licenseType]}
            <span className="text-muted-foreground block text-xs font-normal">
              {user.status === 'DEACTIVATED' ? 'Seat released' : 'Holds a seat'}
            </span>
          </Meta>
          <Meta label="Security">{user.mfaEnabled ? 'MFA is on' : 'MFA is off'}</Meta>
          <Meta label="Joined on">{formatDate(user.createdAt)}</Meta>
        </dl>
        <Separator />
        <div className="flex flex-col gap-2">
          <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
            Quick actions
          </h3>
          {items.length === 0 ? (
            <p className="text-muted-foreground text-sm">Your role has no actions for this account.</p>
          ) : (
            items.map((item) => (
              <Button
                key={item.key}
                variant="ghost"
                disabled={item.disabled}
                onClick={item.onClick}
                className={`bg-muted/60 w-full justify-start ${item.destructive ? 'text-destructive hover:text-destructive' : ''}`}
              >
                <item.icon data-icon="inline-start" aria-hidden />
                {item.label}
              </Button>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  )
}
