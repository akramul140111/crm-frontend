'use client'

import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { notify } from '@/components/admin/notify'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import {
  partnerImpersonationProblem,
  partnerTarget,
  startPartnerSession,
} from '@/features/super-admin/white-label/partners/partner-impersonation'
import type { CrmModule } from '@/lib/crm-module'
import type { Partner } from '@/mocks/white-label/types'
import { useGetSessionQuery } from '@/redux/auth/auth-api'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { impersonationStarted, selectImpersonation } from '@/redux/impersonation/impersonation-slice'
import { selectLoginAsSessions, sessionStarted } from '@/redux/platform-control/login-as-slice'

/**
 * The Login As (impersonation) action for white-label partners, shared by the partners table and the details page.
 * `request(partner)` checks the rules and, if the partner can be entered, opens a confirmation that names the partner,
 * its ID and the CRM. Confirming starts a mock session (a banner shows it) and writes a Login As record; nothing is
 * signed in for real. Replace the dispatches with a backend call when a secure implementation exists.
 */
export function usePartnerImpersonation(crm: CrmModule) {
  const dispatch = useAppDispatch()
  const pathname = usePathname()
  const { data, isLoading } = useGetSessionQuery()
  const active = useAppSelector(selectImpersonation)
  const sessions = useAppSelector((state) => selectLoginAsSessions(state, crm))
  const [pending, setPending] = useState<Partner | null>(null)
  const adminUserId = data?.user.id ?? 'user_001'
  const isSuperAdmin = data?.user.role === 'super-admin'

  const request = (partner: Partner) => {
    if (isLoading) {
      notify.info('Checking your session', 'Try again in a moment.')
      return
    }
    const problem = partnerImpersonationProblem({ partner, isSuperAdmin, active })
    if (problem) {
      notify.error('Cannot log in as this partner', problem)
      return
    }
    setPending(partner)
  }

  const confirm = () => {
    if (!pending) return
    // Check again: the state can change between the menu and the confirmation.
    const problem = partnerImpersonationProblem({ partner: pending, isSuperAdmin, active })
    if (problem) {
      notify.error('Cannot log in as this partner', problem)
      return
    }
    const { record, session } = startPartnerSession({
      partner: pending,
      existingIds: sessions.map((s) => s.id),
      adminUserId,
      returnTo: pathname,
      at: new Date().toISOString(),
    })
    dispatch(sessionStarted({ crm, session: record }))
    dispatch(impersonationStarted(session))
    notify.success(
      'Impersonation started',
      `You are acting as ${session.targetName} at ${pending.name}. Exit from the banner.`,
    )
  }

  const target = pending ? partnerTarget(pending) : null
  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      onOpenChange={(open) => !open && setPending(null)}
      title={`Log in as ${pending?.name ?? 'this partner'}?`}
      description={
        pending && target ? (
          <>
            You will enter an <strong>impersonation session</strong> as <strong>{target.name}</strong> at{' '}
            <strong>{pending.name}</strong> (<span className="font-mono">{pending.id}</span>,{' '}
            {crmOption(crm).label}). A banner stays on every page until you exit, and the session is recorded
            in Login As Sessions. This is a simulation: you stay signed in as yourself, and nothing at the
            partner is changed.
          </>
        ) : null
      }
      confirmLabel="Start impersonation"
      onConfirm={confirm}
    />
  )

  return { request, dialog, active }
}
