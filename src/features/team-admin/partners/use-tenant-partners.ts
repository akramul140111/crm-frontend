'use client'

import { useCallback, useMemo } from 'react'
import { loanFileRows, type LoanFileRow } from '@/features/team-admin/leads-crm/loan-files/loan-files-data'
import { transactionRows } from '@/features/team-admin/leads-crm/listings/listings-data'
import { useRecordsData } from '@/features/team-admin/leads-crm/records/use-records'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import { useTenantLeads, type TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import type { PartnerDeal } from '@/features/team-admin/partners/partner-model'
import type {
  Lender,
  LenderContact,
  LenderGuideline,
  LenderProduct,
  LenderSubmission,
  OutboundReferral,
  PartnerActivity,
  ReferralFee,
  ReferralPartner,
} from '@/features/team-admin/partners/partner-types'
import { fullName } from '@/features/team-admin/people/people-data'
import { communicationNow } from '@/redux/communication/clock'
import { useAppSelector } from '@/redux/hooks'
import { selectPartnersState } from '@/redux/team-admin/partners-slice'
import { leads as sampleLeads } from '@/mocks/modules/lead-management'
import { mortgageLoans } from '@/mocks/modules/mortgage-crm'
import { transactions } from '@/mocks/modules/offers-transactions'

/** The signed-in organization's referral partners and lenders, with the leads, loans and deals they touch. */
export interface TenantPartners {
  leads: TenantLeads
  partners: ReferralPartner[]
  fees: ReferralFee[]
  outbound: OutboundReferral[]
  activity: PartnerActivity[]
  lenders: Lender[]
  guidelines: LenderGuideline[]
  contacts: LenderContact[]
  products: LenderProduct[]
  submissions: LenderSubmission[]
  /** The deals a partner sent: loans in the Mortgage CRM, transactions in the Realtor CRM. */
  deals: PartnerDeal[]
  /** The loan files of the organization, to submit to a lender. */
  loanFiles: LoanFileRow[]
  now: number
  /** The leads of this CRM that a partner sent. */
  leadsOf: (partnerId: string) => LeadRecord[]
  nameOf: (userId: string | null | undefined) => string
  partnerName: (partnerId: string) => string
  lenderName: (lenderId: string) => string
  loanName: (loanId: string) => string
}

/** The partners and lenders of the signed-in organization, or null while the session loads or when it has no CRM. */
export function useTenantPartners(): TenantPartners | null {
  const leads = useTenantLeads()
  const state = useAppSelector(selectPartnersState)
  const now = communicationNow()
  const minute = Math.floor(now / 60_000)
  const people = leads?.people ?? null
  const tenantId = people?.tenantId ?? ''
  const crm = people?.crm ?? 'mortgage'

  const nameOf = useCallback(
    (userId: string | null | undefined) => {
      const user = people?.users.find((u) => u.id === userId)
      return user ? fullName(user) : userId ? 'Former member' : 'Nobody'
    },
    [people],
  )
  // The loan files and deals do not change in the session, so they are worked out once per organization.
  const records = useRecordsData()
  const loanFiles = useMemo(
    () => (crm === 'mortgage' ? loanFileRows(tenantId, records) : []),
    [crm, tenantId, records],
  )
  const deals = useMemo<PartnerDeal[]>(() => {
    if (crm === 'mortgage') {
      return mortgageLoans
        .filter((l) => l.tenantId === tenantId && l.referralPartnerId)
        .map((l) => {
          const row = loanFiles.find((r) => r.id === l.id)
          return {
            kind: 'LOAN' as const,
            id: l.id,
            label: l.loanNumber,
            client: row?.borrower ?? 'Borrower',
            partnerId: l.referralPartnerId as string,
            basisAmount: l.loanAmount,
            status: l.status,
            closed: l.status === 'CLOSED',
            closedAt: l.closedAt ?? null,
          }
        })
    }
    const rows = transactionRows(tenantId)
    return transactions
      .filter((t) => t.tenantId === tenantId && t.referralPartnerId)
      .map((t) => ({
        kind: 'TRANSACTION' as const,
        id: t.id,
        label: t.id,
        client: rows.find((r) => r.id === t.id)?.client ?? 'Client',
        partnerId: t.referralPartnerId as string,
        basisAmount: t.grossCommission,
        status: t.status,
        closed: t.status === 'CLOSED',
        closedAt: t.actualClosingDate ?? null,
      }))
  }, [crm, tenantId, loanFiles])

  return useMemo(() => {
    if (!leads) return null
    const mine = <T extends { tenantId: string }>(items: readonly T[]) =>
      items.filter((i) => i.tenantId === tenantId)
    const partners = mine(state.partners)
    const lenders = mine(state.lenders)
    return {
      leads,
      partners,
      fees: mine(state.fees),
      outbound: mine(state.outbound),
      activity: mine(state.activity),
      lenders,
      guidelines: mine(state.guidelines),
      contacts: mine(state.contacts),
      products: mine(state.products),
      submissions: mine(state.submissions),
      deals,
      loanFiles,
      now,
      leadsOf: (partnerId: string) =>
        leads.allLeads.filter((l) => sampleLeads.find((s) => s.id === l.id)?.referralPartnerId === partnerId),
      nameOf,
      partnerName: (id: string) => partners.find((p) => p.id === id)?.fullName ?? 'A removed partner',
      lenderName: (id: string) => lenders.find((l) => l.id === id)?.name ?? 'A removed lender',
      loanName: (id: string) => {
        const row = loanFiles.find((r) => r.id === id)
        return row ? `${row.loanNumber} · ${row.borrower}` : id
      },
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the page time is read at the minute it was rebuilt
  }, [leads, state, tenantId, deals, loanFiles, nameOf, minute])
}
