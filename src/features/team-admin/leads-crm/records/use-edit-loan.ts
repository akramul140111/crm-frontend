'use client'

import { useMemo } from 'react'
import { notify } from '@/components/admin/notify'
import {
  UPDATE_LOAN_PERMISSION,
  buildLoanChanges,
  type EditLoanValues,
} from '@/features/team-admin/leads-crm/records/edit-loan'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { statusLabel } from '@/features/team-admin/leads-crm/loan-files/loan-files-data'
import type { MortgageLoan } from '@/mocks/modules/mortgage-crm'
import { communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch } from '@/redux/hooks'
import { leadNoteAdded } from '@/redux/team-admin/leads-slice'
import { loanUpdated } from '@/redux/team-admin/records-slice'
import { auditLogged } from '@/redux/team-admin/reports-slice'

/** What saving an edit says: how many fields changed, or why it was refused. */
export type EditLoanResult = { ok: true; changed: number } | { ok: false; error: string }

/**
 * Changing a loan file, for a person with the permission. The change is written to the store, in the audit log (every field
 * with its old and new value) and on the timeline of the file's lead. Nothing is sent anywhere: it lasts for this browser tab.
 */
export function useEditLoan(scope: TenantLeads) {
  const dispatch = useAppDispatch()
  const { people } = scope

  return useMemo(
    () => ({
      /** Whether the signed-in person may change loan files at all. */
      mayEdit: people.can(UPDATE_LOAN_PERMISSION),

      save(loan: MortgageLoan, values: EditLoanValues): EditLoanResult {
        if (!people.can(UPDATE_LOAN_PERMISSION)) return { ok: false, error: 'You may not change loan files.' }
        if (loan.tenantId !== people.tenantId)
          return { ok: false, error: 'This loan file does not belong to your organization.' }
        const nowIso = communicationNowIso()
        const { changes, list } = buildLoanChanges(loan, values, nowIso)
        if (list.length === 0) {
          notify.success('Nothing to save', `${loan.loanNumber} is as it was.`)
          return { ok: true, changed: 0 }
        }
        dispatch(loanUpdated({ loanId: loan.id, changes }))
        dispatch(
          auditLogged({
            tenantId: people.tenantId,
            action: 'LOAN_FILE_UPDATED',
            category: 'USER_ACTION',
            entityType: 'MORTGAGE_LOAN',
            entityId: loan.id,
            changes: list,
            byUserId: people.actorId,
            at: nowIso,
          }),
        )
        if (loan.leadId) {
          const status = list.find((c) => c.field === 'status')
          dispatch(
            leadNoteAdded({
              leadId: loan.leadId,
              kind: 'NOTE',
              text: status
                ? `Loan file ${loan.loanNumber} was updated: status is now ${statusLabel(String(status.newValue))}`
                : `Loan file ${loan.loanNumber} was updated`,
              byUserId: people.actorId,
            }),
          )
        }
        notify.success('Loan file updated', `${loan.loanNumber} was saved.`)
        return { ok: true, changed: list.length }
      },
    }),
    [dispatch, people],
  )
}

export type EditLoan = ReturnType<typeof useEditLoan>
