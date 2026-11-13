'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { SelectField, TextField } from '@/components/admin/form-fields'
import { notify } from '@/components/admin/notify'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { MOCK_NOW } from '@/features/super-admin/platform-control/shared/format'
import {
  CRM_LICENSE,
  LICENSE_LABEL,
  emailTaken,
  expiryFrom,
  fullName,
  hasFreeSeat,
  licenseOptions,
  nextId,
  nowIso,
} from '@/features/team-admin/people/people-data'
import { rolesForCrms, userRoleProblem } from '@/features/team-admin/people/people-rules'
import type { LicenseType, TeamUser } from '@/features/team-admin/people/types'
import type { TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { selectPeople, userInvited, userUpdated } from '@/redux/team-admin/people-slice'

const NO_TEAM = 'none'

const inviteSchema = z.object({
  firstName: z.string().trim().min(1, 'Enter a first name').max(60, 'Use 60 characters or fewer'),
  lastName: z.string().trim().min(1, 'Enter a last name').max(60, 'Use 60 characters or fewer'),
  email: z.string().trim().min(1, 'Enter an email address').pipe(z.email('Enter a valid email address')),
  roleId: z.string().min(1, 'Choose a role'),
  teamId: z.string(),
  license: z.string().min(1, 'Choose the CRM access'),
})
type InviteValues = z.infer<typeof inviteSchema>

const editSchema = z.object({
  firstName: z.string().trim().min(1, 'Enter a first name').max(60, 'Use 60 characters or fewer'),
  lastName: z.string().trim().min(1, 'Enter a last name').max(60, 'Use 60 characters or fewer'),
  phone: z.string().trim().max(30, 'Use 30 characters or fewer'),
  title: z.string().trim().max(80, 'Use 80 characters or fewer'),
  roleId: z.string().min(1, 'Choose a role'),
  teamId: z.string(),
})
type EditValues = z.infer<typeof editSchema>

const teamOptions = (scope: TenantPeople) => [
  { value: NO_TEAM, label: 'No team' },
  ...scope.teams.filter((t) => t.status === 'ACTIVE').map((t) => ({ value: t.id, label: t.name })),
]

const roleOptions = (scope: TenantPeople) =>
  rolesForCrms(scope.roles, scope.access.crms).map((role) => ({ value: role.id, label: role.name }))

/** The wording of the dialog: the Users page "adds" a user, the Invitations page "invites" one. The flow is the same. */
export type UserDialogMode = 'add' | 'invite'

const WORDING: Record<
  UserDialogMode,
  { title: string; description: string; submit: string; toast: string; toastBody: string }
> = {
  add: {
    title: 'Add a user',
    description:
      'Add the person to your account. They get an email with a link to set a password, and show as Invited until they sign in. Sample data: no email is sent.',
    submit: 'Add user',
    toast: 'User added',
    toastBody: 'was added in this session only. No email was sent.',
  },
  invite: {
    title: 'Invite a user',
    description:
      'They get an email with a link to set a password. The invitation stays open for 7 days. Sample data: no email is sent.',
    submit: 'Send invitation',
    toast: 'Invitation sent',
    toastBody: 'was invited in this session only. No email was sent.',
  },
}

/**
 * Adds or invites a colleague to the account. They appear in Users as "Invited" and in Invitations as "Pending", and take a
 * seat in each CRM they get access to. Sample data: no email is sent and nothing is saved beyond this tab.
 */
export function InviteUserDialog({
  open,
  onOpenChange,
  scope,
  defaultTeamId,
  mode = 'invite',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  scope: TenantPeople
  defaultTeamId?: string
  mode?: UserDialogMode
}) {
  const words = WORDING[mode]
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{words.title}</DialogTitle>
          <DialogDescription>{words.description}</DialogDescription>
        </DialogHeader>
        {open && (
          <InviteForm
            scope={scope}
            defaultTeamId={defaultTeamId}
            mode={mode}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function InviteForm({
  scope,
  defaultTeamId,
  mode,
  onDone,
}: {
  scope: TenantPeople
  defaultTeamId?: string
  mode: UserDialogMode
  onDone: () => void
}) {
  const words = WORDING[mode]
  const dispatch = useAppDispatch()
  const everyone = useAppSelector(selectPeople)
  const licenses = licenseOptions(scope.access.crms)
  const { control, handleSubmit, setError } = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      roleId: '',
      teamId: defaultTeamId ?? NO_TEAM,
      license: CRM_LICENSE[scope.crm],
    },
  })
  const license = useWatch({ control, name: 'license' }) as LicenseType
  const seatFree = licenses.includes(license)
    ? hasFreeSeat(scope.seats, scope.users, scope.tenantId, license)
    : true

  const onSubmit = (values: InviteValues) => {
    const pendingEmails = everyone.invitations
      .filter((i) => i.status === 'SENT')
      .map((i) => ({ id: i.id, email: i.email }))
    if (emailTaken(everyone.users, values.email) || emailTaken(pendingEmails, values.email)) {
      setError('email', { message: 'This email already has an account or an open invitation' })
      return
    }
    if (!seatFree) return
    const sentAt = nowIso()
    const user: TeamUser = {
      id: nextId('user', everyone.users),
      tenantId: scope.tenantId,
      roleId: values.roleId,
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      email: values.email.trim(),
      phone: '',
      title: scope.roles.find((r) => r.id === values.roleId)?.name ?? '',
      status: 'INVITED',
      licenseType: values.license as LicenseType,
      primaryTeamId: values.teamId === NO_TEAM ? null : values.teamId,
      // A new person reports to the manager of the team they join.
      managerUserId: scope.teams.find((t) => t.id === values.teamId)?.managerUserId ?? null,
      mfaEnabled: false,
      lastLoginAt: null,
      createdAt: sentAt,
    }
    dispatch(
      userInvited({
        user,
        invitation: {
          id: nextId('invitation', everyone.invitations),
          tenantId: scope.tenantId,
          kind: 'TEAM_MEMBER',
          email: user.email,
          name: fullName(user),
          roleId: user.roleId,
          portalType: null,
          userId: user.id,
          invitedByUserId: scope.actorId,
          sentAt,
          expiresAt: expiryFrom(MOCK_NOW),
          acceptedAt: null,
          status: 'SENT',
        },
      }),
    )
    notify.success(words.toast, `${fullName(user)} ${words.toastBody}`)
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={control} name="firstName" label="First name" autoComplete="off" />
          <TextField control={control} name="lastName" label="Last name" autoComplete="off" />
        </div>
        <TextField control={control} name="email" label="Work email" type="email" autoComplete="off" />
        <SelectField
          control={control}
          name="roleId"
          label="Role"
          description="What the person can do. You can change it later."
          options={roleOptions(scope)}
          placeholder="Choose a role"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField control={control} name="teamId" label="Team" options={teamOptions(scope)} />
          <SelectField
            control={control}
            name="license"
            label="CRM access"
            options={licenses.map((value) => ({ value, label: LICENSE_LABEL[value] }))}
          />
        </div>
      </FieldGroup>
      {!seatFree && (
        <Alert variant="destructive">
          <AlertDescription>
            No seat is free for {LICENSE_LABEL[license]}. Add seats in Plan, Seats &amp; Modules, or
            deactivate someone who has left.
          </AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={!seatFree}>
          {words.submit}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Changes a user's name, contact details, role and primary team. The email and the CRM access are not editable here. */
export function EditUserDialog({
  user,
  onOpenChange,
  scope,
}: {
  user: TeamUser | null
  onOpenChange: (open: boolean) => void
  scope: TenantPeople
}) {
  return (
    <Dialog open={user !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit user</DialogTitle>
          <DialogDescription>
            Changes stay in this browser tab. A new role applies the next time the person signs in.
          </DialogDescription>
        </DialogHeader>
        {user && <EditForm key={user.id} user={user} scope={scope} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function EditForm({ user, scope, onDone }: { user: TeamUser; scope: TenantPeople; onDone: () => void }) {
  const dispatch = useAppDispatch()
  const isSelf = user.id === scope.actorId
  const canChangeRole = scope.can('user:update')
  const { control, handleSubmit, setError } = useForm<EditValues>({
    resolver: zodResolver(editSchema),
    defaultValues: {
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      title: user.title,
      roleId: user.roleId,
      teamId: user.primaryTeamId ?? NO_TEAM,
    },
  })
  // A user may hold a role that is not offered for new people (an older role); keep it listed so the form is valid.
  const roles = useMemo(() => {
    const options = roleOptions(scope)
    return options.some((o) => o.value === user.roleId)
      ? options
      : [
          ...options,
          {
            value: user.roleId,
            label: scope.roles.find((r) => r.id === user.roleId)?.name ?? 'Current role',
          },
        ]
  }, [scope, user.roleId])

  const onSubmit = (values: EditValues) => {
    const problem = userRoleProblem(scope.users, user, values.roleId, scope.actorId)
    if (problem) {
      setError('roleId', { message: problem })
      return
    }
    dispatch(
      userUpdated({
        id: user.id,
        changes: {
          firstName: values.firstName.trim(),
          lastName: values.lastName.trim(),
          phone: values.phone.trim(),
          title: values.title.trim(),
          roleId: values.roleId,
          primaryTeamId: values.teamId === NO_TEAM ? null : values.teamId,
        },
      }),
    )
    notify.success(
      'User updated',
      `${values.firstName.trim()} ${values.lastName.trim()} was updated in this session only.`,
    )
    onDone()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={control} name="firstName" label="First name" autoComplete="off" />
          <TextField control={control} name="lastName" label="Last name" autoComplete="off" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField control={control} name="phone" label="Phone" type="tel" autoComplete="off" />
          <TextField control={control} name="title" label="Job title" autoComplete="off" />
        </div>
        <SelectField
          control={control}
          name="roleId"
          label="Role"
          description={isSelf ? 'You cannot change your own role.' : undefined}
          options={roles}
          disabled={isSelf || !canChangeRole}
        />
        <SelectField control={control} name="teamId" label="Primary team" options={teamOptions(scope)} />
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Save changes</Button>
      </DialogFooter>
    </form>
  )
}
