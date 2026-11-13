'use client'

import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { notify } from '@/components/admin/notify'
import { fullName, hasFreeSeat } from '@/features/team-admin/people/people-data'
import { userStatusProblem } from '@/features/team-admin/people/people-rules'
import type { TeamUser, UserStatus } from '@/features/team-admin/people/types'
import type { TenantPeople } from '@/features/team-admin/people/use-tenant-people'
import { useAppDispatch } from '@/redux/hooks'
import { invitationResent, userMfaReset, userStatusChanged } from '@/redux/team-admin/people-slice'

type Pending = { kind: 'status'; user: TeamUser; next: UserStatus } | { kind: 'mfa'; user: TeamUser }

/**
 * The actions on a user that the Users list and the user's own page share: suspend, deactivate, reactivate, reset MFA and
 * resend an invitation. Taking access away or clearing MFA asks first; the rules (no acting on yourself, always one
 * active Team Admin, a free seat to come back) are checked before anything changes. Render `dialogs` once on the page.
 */
export function useUserActions(scope: TenantPeople) {
  const dispatch = useAppDispatch()
  const [pending, setPending] = useState<Pending | null>(null)

  const applyStatus = (user: TeamUser, next: UserStatus) => {
    dispatch(userStatusChanged({ id: user.id, status: next }))
    const verb = next === 'ACTIVE' ? 'reactivated' : next === 'SUSPENDED' ? 'suspended' : 'deactivated'
    notify.success(`User ${verb}`, `${fullName(user)} was ${verb} in this session only.`)
  }

  const requestStatus = (user: TeamUser, next: UserStatus) => {
    const problem = userStatusProblem(scope.users, user, next, scope.actorId)
    if (problem) return notify.error('Cannot change this user', problem)
    if (
      next === 'ACTIVE' &&
      user.status === 'DEACTIVATED' &&
      !hasFreeSeat(scope.seats, scope.users, scope.tenantId, user.licenseType)
    ) {
      return notify.error('No seat is free', `Add seats before bringing ${fullName(user)} back.`)
    }
    // Reactivating is safe and quick; taking access away asks first.
    if (next === 'ACTIVE') applyStatus(user, next)
    else setPending({ kind: 'status', user, next })
  }

  const requestMfaReset = (user: TeamUser) => setPending({ kind: 'mfa', user })

  const resendInvitation = (user: TeamUser) => {
    const invitation = scope.invitations.find((i) => i.userId === user.id && i.status === 'SENT')
    if (!invitation) return
    dispatch(invitationResent(invitation.id))
    notify.success('Invitation resent', `${fullName(user)} has a fresh 7-day invitation. No email was sent.`)
  }

  const isStatus = pending?.kind === 'status'
  const suspending = isStatus && pending.next === 'SUSPENDED'
  const name = pending ? fullName(pending.user) : ''

  const dialogs = (
    <ConfirmDialog
      open={pending !== null}
      onOpenChange={(open) => !open && setPending(null)}
      title={
        pending?.kind === 'mfa'
          ? 'Reset this user’s MFA?'
          : suspending
            ? 'Suspend this user?'
            : 'Deactivate this user?'
      }
      description={
        pending?.kind === 'mfa' ? (
          <>
            {name}’s second factor is removed. They are asked to set it up again the next time they sign in.
            Sample data: nothing is saved beyond this tab.
          </>
        ) : suspending ? (
          <>
            {name} will not be able to sign in until you reactivate them. They keep their seat and their
            records.
          </>
        ) : (
          <>
            {name} will not be able to sign in, and their seat is freed for someone else. Their records stay.
            Sample data: nothing is saved beyond this tab.
          </>
        )
      }
      confirmLabel={pending?.kind === 'mfa' ? 'Reset MFA' : suspending ? 'Suspend' : 'Deactivate'}
      destructive
      onConfirm={() => {
        if (!pending) return
        if (pending.kind === 'mfa') {
          dispatch(userMfaReset(pending.user.id))
          notify.success(
            'MFA reset',
            `${name} will set up MFA again at the next sign-in. Sample data: this tab only.`,
          )
        } else {
          applyStatus(pending.user, pending.next)
        }
      }}
    />
  )

  return { requestStatus, requestMfaReset, resendInvitation, dialogs }
}
