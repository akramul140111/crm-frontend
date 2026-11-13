'use client'

import { useMemo, useState } from 'react'
import { StatusBadge } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useLoanLender } from '@/features/team-admin/leads-crm/lead-detail/use-loan-lender'
import type { LeadDetail } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-data'
import { FieldGrid, MiniTable, SectionCard } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { pipelineSlots, slotIndexOfStage } from '@/features/team-admin/workflow/evaluate'
import {
  loanFactsOf,
  matchLenders,
  readyForMatching,
  RULE_LABEL,
} from '@/features/team-admin/partners/lender-matching'
import { usd } from '@/features/team-admin/people/users/format'
import { useAppSelector } from '@/redux/hooks'
import { selectPartnersState } from '@/redux/team-admin/partners-slice'

/** The id of the Pre-Qualification phase in the Mortgage workflow. */
export const PRE_QUALIFICATION_PHASE = 'PRE_QUALIFICATION_PRE_APPROVAL'

/** Whether a Mortgage lead is in the Pre-Qualification phase of its pipeline. A custom pipeline has no phases. */
export function isInPreQualification(lead: Pick<LeadRecord, 'vertical' | 'pipelineId' | 'stageId'>): boolean {
  if (lead.vertical !== 'MORTGAGE') return false
  const slots = pipelineSlots(lead.pipelineId)
  if (!slots) return false
  const index = slotIndexOfStage(slots, lead.stageId)
  return index >= 0 && slots[index].phase.id === PRE_QUALIFICATION_PHASE
}

/**
 * Lender matching for a Mortgage lead that is being pre-qualified. It checks the loan against every product of the
 * organization's lenders, lists the ones the loan fits (the lender the team rates highest first) and, for the others, the
 * rules the loan fails. A person with permission to change lenders can give the loan to a lender that fits, which writes
 * a line on the timeline and in the audit log. A match is a suggestion; nothing is sent to the lender.
 */
export function LenderMatchingCard({
  lead,
  scope,
  detail,
}: {
  lead: LeadRecord
  scope: TenantLeads
  detail: LeadDetail
}) {
  const { people } = scope
  const state = useAppSelector(selectPartnersState)
  const [showAll, setShowAll] = useState(false)
  // A loan file that was just made has no property or credit score yet: it is treated as not ready to match.
  const found = detail.mortgage?.loan ?? null
  const loan = found && readyForMatching(found) ? found : null
  const { canAssign, current, currentLender, currentProduct, assign, remove } = useLoanLender(
    lead,
    scope,
    loan?.id ?? null,
  )

  const lenders = useMemo(
    () => state.lenders.filter((l) => l.tenantId === people.tenantId),
    [state.lenders, people.tenantId],
  )
  const matches = useMemo(
    () =>
      loan
        ? matchLenders(
            loanFactsOf(loan),
            lenders,
            state.products.filter((p) => p.tenantId === people.tenantId),
          )
        : [],
    [loan, lenders, state.products, people.tenantId],
  )

  if (!isInPreQualification(lead) || !people.can('lender:read')) return null

  const header = {
    id: 'lender-matching',
    title: 'Lender matching',
    description:
      'Lenders whose products fit this loan, so the borrower can be pre-qualified with one. A match is a suggestion, not an approval.',
  }
  if (!loan) {
    return (
      <SectionCard {...header}>
        <p className="text-muted-foreground text-sm">
          Lenders can be matched once there is a loan file with the loan amount, property and credit score.
        </p>
      </SectionCard>
    )
  }

  const facts = loanFactsOf(loan)
  const fits = matches.filter((m) => m.eligible)
  const rest = matches.filter((m) => !m.eligible)
  const shown = showAll || fits.length === 0 ? matches : fits

  return (
    <SectionCard {...header}>
      <FieldGrid
        items={[
          {
            label: 'Loan',
            value: `${loan.loanType.replace(/_/g, ' ')} · ${facts.transactionType.toLowerCase()}`,
          },
          { label: 'Amount', value: usd(facts.loanAmount) },
          { label: 'Property', value: `${facts.propertyType.replace(/_/g, ' ')}, ${facts.state}` },
          { label: 'Occupancy', value: facts.occupancy.replace(/_/g, ' ') },
          { label: 'Credit score', value: facts.creditScore },
          { label: 'LTV', value: `${facts.ltv}%` },
          { label: 'DTI', value: `${facts.dti}%` },
        ]}
      />

      <div
        className="bg-muted/50 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
        data-slot="chosen-lender"
      >
        {currentLender ? (
          <>
            <span>
              Chosen lender: <strong>{currentLender.name}</strong>
              {currentProduct ? ` (${currentProduct.name})` : ''}
            </span>
            {canAssign && (
              <Button variant="outline" size="sm" onClick={remove}>
                Remove lender
              </Button>
            )}
          </>
        ) : (
          <span className="text-muted-foreground">No lender is chosen for this loan yet.</span>
        )}
      </div>

      <p className="text-muted-foreground text-sm" role="status">
        {fits.length === 0
          ? 'No lender product fits this loan. The rules each one fails are below.'
          : `${fits.length} of ${matches.length} lender products fit this loan.`}
      </p>

      <MiniTable
        caption="Lender matches"
        rows={shown}
        getKey={(m) => m.product.id}
        empty="The organization has no lenders yet."
        columns={[
          {
            header: 'Lender',
            cell: (m) => (
              <span className="flex flex-col">
                <span className="font-medium">{m.lender.name}</span>
                <span className="text-muted-foreground text-xs">
                  Relationship {m.lender.relationScore}/100
                </span>
              </span>
            ),
          },
          { header: 'Product', cell: (m) => m.product.name },
          {
            header: 'Fit',
            cell: (m) =>
              m.eligible ? (
                <StatusBadge tone="success">Fits</StatusBadge>
              ) : (
                <span className="flex flex-col gap-1">
                  <StatusBadge tone="danger">Does not fit</StatusBadge>
                  <span className="text-muted-foreground text-xs">
                    {m.failed.map((c) => `${RULE_LABEL[c.code]}: ${c.detail}`).join('; ')}
                  </span>
                </span>
              ),
          },
          {
            header: 'Action',
            cell: (m) => {
              const chosen = current?.productId === m.product.id
              if (chosen) return <Badge variant="secondary">Chosen</Badge>
              if (!m.eligible || !canAssign) return null
              return (
                <Button
                  size="sm"
                  variant="outline"
                  aria-label={`Choose ${m.lender.name}, ${m.product.name}`}
                  onClick={() => assign(m.lender, m.product)}
                >
                  {current ? 'Switch to this' : 'Choose'}
                </Button>
              )
            },
          },
        ]}
      />

      {fits.length > 0 && rest.length > 0 && (
        <Button variant="link" size="sm" className="self-start px-0" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show only the lenders that fit' : `Show the ${rest.length} that do not fit`}
        </Button>
      )}
    </SectionCard>
  )
}
