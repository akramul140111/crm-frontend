'use client'

import { notify } from '@/components/admin/notify'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import type {
  Lender,
  LenderProduct,
  LoanLenderAssignment,
} from '@/features/team-admin/partners/partner-types'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { leadNoteAdded } from '@/redux/team-admin/leads-slice'
import {
  lenderAssignedToLoan,
  lenderRemovedFromLoan,
  selectPartnersState,
} from '@/redux/team-admin/partners-slice'
import { auditLogged } from '@/redux/team-admin/reports-slice'

/**
 * The lender of one loan: which one is chosen, whether the signed-in person may change it, and the two ways to change it
 * (choose a lender's product, or take the lender off). Each change is written on the lead's timeline and in the audit log
 * as `LENDER_ASSIGNED`, and the store refuses a product the loan does not fit. Nothing is sent to the lender.
 */
export function useLoanLender(lead: Pick<LeadRecord, 'id'>, scope: TenantLeads, loanId: string | null) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const state = useAppSelector(selectPartnersState)
  const current: LoanLenderAssignment | null = loanId
    ? (state.assignments.find((a) => a.tenantId === people.tenantId && a.loanId === loanId) ?? null)
    : null
  const currentLender = current ? (state.lenders.find((l) => l.id === current.lenderId) ?? null) : null
  const currentProduct = current ? (state.products.find((p) => p.id === current.productId) ?? null) : null

  const audit = (oldLenderId: string | null, newLenderId: string | null) =>
    loanId &&
    dispatch(
      auditLogged({
        tenantId: people.tenantId,
        action: 'LENDER_ASSIGNED',
        category: 'USER_ACTION',
        entityType: 'MORTGAGE_LOAN',
        entityId: loanId,
        changes: [{ field: 'assignedLenderId', oldValue: oldLenderId, newValue: newLenderId }],
        byUserId: people.actorId,
        at: communicationNowIso(),
      }),
    )

  return {
    /** Changing the lender takes permission to update lenders. */
    canAssign: people.can('lender:update'),
    current,
    currentLender,
    currentProduct,
    /** Gives the loan to the lender's product. The caller has checked that the loan fits it. */
    assign(lender: Pick<Lender, 'id' | 'name'>, product: Pick<LenderProduct, 'id' | 'name'>) {
      if (!loanId) return
      dispatch(
        lenderAssignedToLoan({
          tenantId: people.tenantId,
          loanId,
          lenderId: lender.id,
          productId: product.id,
          byUserId: people.actorId,
          at: communicationNowIso(),
        }),
      )
      audit(current?.lenderId ?? null, lender.id)
      dispatch(
        leadNoteAdded({
          leadId: lead.id,
          kind: 'NOTE',
          text: `Lender matched: ${lender.name} (${product.name}) was chosen for the loan`,
          byUserId: people.actorId,
        }),
      )
      notify.success('Lender chosen', `${lender.name} (${product.name}) is now the lender for this loan.`)
    },
    /** Takes the loan off its lender. */
    remove() {
      if (!loanId) return
      dispatch(lenderRemovedFromLoan({ tenantId: people.tenantId, loanId }))
      audit(current?.lenderId ?? null, null)
      dispatch(
        leadNoteAdded({
          leadId: lead.id,
          kind: 'NOTE',
          text: `Lender removed from the loan: ${currentLender?.name ?? 'the lender'}`,
          byUserId: people.actorId,
        }),
      )
      notify.success('Lender removed', 'The loan has no lender now.')
    },
  }
}
