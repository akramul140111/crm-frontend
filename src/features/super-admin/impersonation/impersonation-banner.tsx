'use client'

import { LogOutIcon, UserRoundCogIcon } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { notify } from '@/components/admin/notify'
import { Button } from '@/components/ui/button'
import { crmOption } from '@/features/super-admin/crm/crm-options'
import { formatDateTime } from '@/features/super-admin/platform-control/shared/format'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { impersonationEnded, selectImpersonation } from '@/redux/impersonation/impersonation-slice'
import { sessionEnded } from '@/redux/platform-control/login-as-slice'

/**
 * Shown on every Super Admin page while an impersonation session is active: who the Super Admin is acting as, and a
 * way out. Exiting ends the Login As record, clears the session and returns to the page the Super Admin came from.
 * Mock only: the Super Admin stays signed in as themselves the whole time.
 */
export function ImpersonationBanner() {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const session = useAppSelector(selectImpersonation)
  if (!session) return null

  const exit = () => {
    dispatch(
      sessionEnded({
        crm: session.crm,
        id: session.loginAsSessionId,
        endedAt: new Date().toISOString(),
        endedByUserId: session.adminUserId,
      }),
    )
    dispatch(impersonationEnded())
    notify.success('Impersonation ended', `You are back as yourself. ${session.subjectName} was not changed.`)
    router.push(session.returnTo)
  }

  return (
    <div
      role="status"
      aria-label="Impersonation session"
      data-slot="impersonation-banner"
      className="bg-sidebar-primary text-sidebar-primary-foreground flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 text-sm"
    >
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <UserRoundCogIcon aria-hidden className="size-4 shrink-0" />
        <span>
          <strong>Impersonating {session.subjectName}</strong> as {session.targetName} (
          {crmOption(session.crm).label}
          ), since {formatDateTime(session.startedAt)}. This is a simulation: you are still signed in as
          yourself.
        </span>
      </span>
      <Button size="sm" variant="secondary" onClick={exit}>
        <LogOutIcon data-icon="inline-start" aria-hidden />
        Exit impersonation
      </Button>
    </div>
  )
}
