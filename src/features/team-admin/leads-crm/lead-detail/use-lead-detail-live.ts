'use client'

import { useMemo } from 'react'
import type { LeadDetailLive } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-data'
import { useRecordsData } from '@/features/team-admin/leads-crm/records/use-records'
import { useAppSelector } from '@/redux/hooks'
import { selectPartnersState } from '@/redux/team-admin/partners-slice'
import { selectTasksState } from '@/redux/team-admin/tasks-slice'

/**
 * The tasks, partners, fees and referrals as they are now in the stores, so a lead's page follows what is done on the Tasks,
 * Referral Partners and Referral Fees pages: a task finished, a partner suspended or a fee paid shows on the lead at once.
 */
export function useLeadDetailLive(): LeadDetailLive {
  const tasks = useAppSelector(selectTasksState).tasks
  const partners = useAppSelector(selectPartnersState)
  const records = useRecordsData()
  return useMemo(
    () => ({
      tasks,
      partners: partners.partners,
      fees: partners.fees,
      outbound: partners.outbound,
      records,
    }),
    [tasks, partners.partners, partners.fees, partners.outbound, records],
  )
}
