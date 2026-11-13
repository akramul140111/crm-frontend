'use client'

import { CheckIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { Button } from '@/components/ui/button'
import {
  CreateListingDialog,
  CreateLoanDialog,
  CreateOfferDialog,
  CreateTransactionDialog,
} from '@/features/team-admin/leads-crm/records/create-record-dialogs'
import {
  REASON_NEEDS_ACCEPTED_OFFER,
  REASON_NO_OPEN_LISTING,
  canAcceptOffer,
  type CreateKind,
} from '@/features/team-admin/leads-crm/records/create-records'
import { LeadRecordsTab } from '@/features/team-admin/leads-crm/records/lead-records-tab'
import { useCreateRecords } from '@/features/team-admin/leads-crm/records/use-create-records'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'

const LABEL: Record<CreateKind, string> = {
  loan: 'Create loan file',
  listing: 'Create listing',
  offer: 'Create offer',
  transaction: 'Create deal',
}

/**
 * The Related records tab with the ways to make a record from the lead. A button is there only for a person who holds the
 * permission for that kind of record (a Team Admin holds none of them, so it only reads) and only while the rules allow it: a
 * loan file only when the lead has none, a listing only for a seller with none, an offer only while a listing is open, a deal
 * only once an offer is accepted and the lead has no deal. An offer or deal that is waiting for an earlier step shows its
 * button switched off, with the reason.
 */
export function LeadRecordsPanel({
  lead,
  scope,
  nameOf,
}: {
  lead: LeadRecord
  scope: TenantLeads
  nameOf: (id: string | null | undefined) => string
}) {
  const creator = useCreateRecords(scope)
  const [open, setOpen] = useState<CreateKind | null>(null)
  const [accepting, setAccepting] = useState<{ offerId: string; status: string } | null>(null)

  const button = (kind: CreateKind) => {
    if (!creator.may(kind)) return undefined
    const rule = creator[kind](lead)
    if (rule.ok) {
      return (
        <Button size="sm" onClick={() => setOpen(kind)}>
          <PlusIcon data-icon="inline-start" aria-hidden />
          {LABEL[kind]}
        </Button>
      )
    }
    // Only a step that is still missing is worth showing; "already has one" or "dead lead" is not.
    const waiting =
      (kind === 'offer' && rule.reason === REASON_NO_OPEN_LISTING) ||
      (kind === 'transaction' && rule.reason === REASON_NEEDS_ACCEPTED_OFFER)
    if (!waiting) return undefined
    return (
      <span className="flex items-center gap-2">
        <span className="text-muted-foreground text-xs">{rule.reason}</span>
        <Button size="sm" disabled>
          <PlusIcon data-icon="inline-start" aria-hidden />
          {LABEL[kind]}
        </Button>
      </span>
    )
  }

  const actions = {
    loan: button('loan'),
    listing: button('listing'),
    offer: button('offer'),
    transaction: button('transaction'),
  }

  return (
    <>
      <LeadRecordsTab
        lead={lead}
        scope={scope}
        nameOf={nameOf}
        actions={actions}
        offerAction={
          creator.mayAcceptOffers
            ? ({ offer }) =>
                canAcceptOffer(offer.status) ? (
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={`Mark the offer on ${offer.address} accepted`}
                    onClick={() => setAccepting({ offerId: offer.id, status: offer.status })}
                  >
                    <CheckIcon data-icon="inline-start" aria-hidden />
                    Mark accepted
                  </Button>
                ) : null
            : undefined
        }
      />
      <CreateLoanDialog
        lead={lead}
        scope={scope}
        creator={creator}
        open={open === 'loan'}
        onOpenChange={(o) => !o && setOpen(null)}
      />
      <CreateListingDialog
        lead={lead}
        scope={scope}
        creator={creator}
        open={open === 'listing'}
        onOpenChange={(o) => !o && setOpen(null)}
      />
      <CreateOfferDialog
        lead={lead}
        scope={scope}
        creator={creator}
        open={open === 'offer'}
        onOpenChange={(o) => !o && setOpen(null)}
      />
      <CreateTransactionDialog
        lead={lead}
        scope={scope}
        creator={creator}
        open={open === 'transaction'}
        onOpenChange={(o) => !o && setOpen(null)}
      />
      <ConfirmDialog
        open={accepting !== null}
        onOpenChange={(o) => !o && setAccepting(null)}
        title="Mark this offer accepted?"
        description="The seller agreed to it. A deal can then be made from it. This is recorded on the lead's timeline."
        confirmLabel="Mark accepted"
        onConfirm={() => accepting && creator.acceptOffer(lead, accepting.offerId, accepting.status)}
      />
    </>
  )
}
