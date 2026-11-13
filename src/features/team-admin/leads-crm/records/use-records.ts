'use client'

import { useMemo } from 'react'
import { loanFileRows } from '@/features/team-admin/leads-crm/loan-files/loan-files-data'
import {
  listingRows,
  offerRows,
  transactionRows,
} from '@/features/team-admin/leads-crm/listings/listings-data'
import {
  indexRecordsByLead,
  type LeadRecords,
  type RecordLists,
} from '@/features/team-admin/leads-crm/records/lead-records'
import { mergeRecords, type RecordsData } from '@/features/team-admin/leads-crm/records/records-data'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { useAppSelector } from '@/redux/hooks'
import { selectRecordsState } from '@/redux/team-admin/records-slice'

/**
 * The loan files, listings, offers and transactions as they are now: the sample data and what was created from a lead in this
 * tab. The same object is returned until something is created, so a screen that depends on it does not redo its work.
 */
export function useRecordsData(): RecordsData {
  const created = useAppSelector(selectRecordsState)
  return useMemo(() => mergeRecords(created), [created])
}

/**
 * The records of the signed-in organization for its CRM, as the rows the Loan Files and Listings & Transactions pages show:
 * loan files in the Mortgage CRM; listings, offers and deals in the Realtor CRM. The other CRM's kinds are empty.
 */
export function useRecordLists(scope: TenantLeads): RecordLists {
  const data = useRecordsData()
  const { tenantId, crm } = scope.people
  return useMemo(
    () =>
      crm === 'mortgage'
        ? { loans: loanFileRows(tenantId, data), listings: [], offers: [], transactions: [] }
        : {
            loans: [],
            listings: listingRows(tenantId, data),
            offers: offerRows(tenantId, data),
            transactions: transactionRows(tenantId, undefined, data),
          },
    [crm, tenantId, data],
  )
}

/** The records of every lead of the organization, by lead id. */
export function useLeadRecordsIndex(scope: TenantLeads): ReadonlyMap<string, LeadRecords> {
  const lists = useRecordLists(scope)
  return useMemo(() => indexRecordsByLead(lists), [lists])
}
