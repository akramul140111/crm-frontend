'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { ComingSoonSkeleton } from '@/features/super-admin/pages/coming-soon-skeleton'
import { TEAM_ADMIN_HOME, crmPath } from '@/features/team-admin/navigation/paths'
import { useTeamAdminCrm, useTeamAdminSession } from '@/features/team-admin/session/use-team-admin-session'

/**
 * `/team-admin/dashboard`, where login lands: goes on to the dashboard of the organization's CRM. Which CRM that is comes
 * from the session (the stored choice if the organization has it, else its first CRM), so a Realtor-only organization
 * never lands in the Mortgage CRM. The access gate above explains the cases where there is nowhere to go.
 */
export function TeamAdminLanding() {
  const router = useRouter()
  const session = useTeamAdminSession()
  const crm = useTeamAdminCrm(session.status === 'ready' ? session.access : null)

  useEffect(() => {
    if (crm) router.replace(crmPath(crm, TEAM_ADMIN_HOME))
  }, [crm, router])

  return <ComingSoonSkeleton />
}
