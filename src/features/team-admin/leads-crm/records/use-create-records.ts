'use client'

import { useMemo } from 'react'
import { notify } from '@/components/admin/notify'
import {
  ANSWER_OFFER_PERMISSION,
  CREATE_PERMISSION,
  buildListing,
  buildLoan,
  buildOffer,
  buildTransaction,
  canAcceptOffer,
  listingEligibility,
  loanEligibility,
  offerEligibility,
  pipelineForLoan,
  transactionEligibility,
  underContractStage,
  type CreateKind,
  type Eligibility,
  type ListingValues,
  type LoanValues,
  type OfferValues,
  type RecordTemplates,
  type TransactionValues,
} from '@/features/team-admin/leads-crm/records/create-records'
import { SAMPLE_RECORDS } from '@/features/team-admin/leads-crm/records/records-data'
import { useRecordsData } from '@/features/team-admin/leads-crm/records/use-records'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { communicationNow, communicationNowIso } from '@/redux/communication/clock'
import { useAppDispatch, useAppSelector } from '@/redux/hooks'
import { selectPipelines } from '@/redux/pipeline-builder/pipeline-builder-slice'
import { leadNoteAdded } from '@/redux/team-admin/leads-slice'
import {
  listingCreated,
  loanCreated,
  offerAccepted,
  offerCreated,
  transactionCreated,
} from '@/redux/team-admin/records-slice'
import { auditLogged } from '@/redux/team-admin/reports-slice'

/** The sample's own records, kept as the pattern a new record is made from, so every field is present. */
const TEMPLATES: RecordTemplates = {
  loan: SAMPLE_RECORDS.loans[0],
  borrower: SAMPLE_RECORDS.borrowers[0],
  property: SAMPLE_RECORDS.properties[0],
  listing: SAMPLE_RECORDS.listings[0],
  offer: SAMPLE_RECORDS.offers[0],
  transaction: SAMPLE_RECORDS.transactions[0],
  buyer: SAMPLE_RECORDS.buyers[0],
  seller: SAMPLE_RECORDS.sellers[0],
}

/** What a creation says when it works, or why it did not. */
export type CreateResult = { ok: true; id: string } | { ok: false; error: string }

/**
 * Making a loan file, listing, offer or deal from a lead, and accepting an offer. Each one is made only by a person with the
 * permission and only when the one-to-one rules allow it; it is written to the store, on the lead's timeline and in the audit
 * log. Nothing is sent anywhere: the records last for this browser tab.
 */
export function useCreateRecords(scope: TenantLeads) {
  const dispatch = useAppDispatch()
  const { people } = scope
  const data = useRecordsData()
  const pipelines = useAppSelector((s) => selectPipelines(s, people.crm))

  return useMemo(() => {
    const note = (lead: LeadRecord, text: string) =>
      dispatch(leadNoteAdded({ leadId: lead.id, kind: 'NOTE', text, byUserId: people.actorId }))
    const audit = (action: string, entityType: string, entityId: string, lead: LeadRecord, nowIso: string) =>
      dispatch(
        auditLogged({
          tenantId: people.tenantId,
          action,
          category: 'USER_ACTION',
          entityType,
          entityId,
          changes: [{ field: 'leadId', oldValue: null, newValue: lead.id }],
          byUserId: people.actorId,
          at: nowIso,
        }),
      )
    const now = () => ({ nowIso: communicationNowIso(), year: new Date(communicationNow()).getUTCFullYear() })
    const refuse = (why: Eligibility): CreateResult => ({
      ok: false,
      error: why.ok ? 'This cannot be made now.' : why.reason,
    })

    return {
      data,
      pipelines,
      /** Whether the signed-in person may make this kind of record at all. */
      may: (kind: CreateKind) => people.can(CREATE_PERMISSION[kind]),
      mayAcceptOffers: people.can(ANSWER_OFFER_PERMISSION),
      loan: (lead: LeadRecord) => loanEligibility(lead, data),
      listing: (lead: LeadRecord) => listingEligibility(lead, data),
      offer: (lead: LeadRecord) => offerEligibility(lead, data),
      transaction: (lead: LeadRecord) => transactionEligibility(lead, data),

      createLoan(lead: LeadRecord, values: LoanValues): CreateResult {
        if (!people.can(CREATE_PERMISSION.loan)) return { ok: false, error: 'You may not make loan files.' }
        const rule = loanEligibility(lead, data)
        if (!rule.ok) return refuse(rule)
        const pipeline = pipelineForLoan(values.loanPurpose, values.loanType, pipelines, people.tenantId)
        if (!pipeline)
          return { ok: false, error: 'Your organization has no active pipeline for this kind of loan.' }
        const { nowIso, year } = now()
        const made = buildLoan({ lead, values, pipeline, data, templates: TEMPLATES, year, nowIso })
        dispatch(loanCreated(made))
        note(lead, `Loan file ${made.loan.loanNumber} was created from this lead`)
        audit('LOAN_FILE_CREATED', 'MORTGAGE_LOAN', made.loan.id, lead, nowIso)
        notify.success('Loan file created', `${made.loan.loanNumber} was made for ${lead.contactName}.`)
        return { ok: true, id: made.loan.id }
      },

      createListing(lead: LeadRecord, values: ListingValues): CreateResult {
        if (!people.can(CREATE_PERMISSION.listing)) return { ok: false, error: 'You may not make listings.' }
        const rule = listingEligibility(lead, data)
        if (!rule.ok) return refuse(rule)
        const { nowIso } = now()
        const made = buildListing({ lead, values, data, templates: TEMPLATES, nowIso })
        dispatch(listingCreated(made))
        note(lead, `Listing created from this lead: ${values.street}, ${values.city}`)
        audit('LISTING_CREATED', 'LISTING', made.listing.id, lead, nowIso)
        notify.success(
          'Listing created',
          `${values.street}, ${values.city} is listed for ${lead.contactName}.`,
        )
        return { ok: true, id: made.listing.id }
      },

      createOffer(lead: LeadRecord, values: OfferValues): CreateResult {
        if (!people.can(CREATE_PERMISSION.offer)) return { ok: false, error: 'You may not make offers.' }
        const rule = offerEligibility(lead, data)
        if (!rule.ok) return refuse(rule)
        const listing = rule.listings.find((l) => l.id === values.listingId)
        if (!listing) return { ok: false, error: 'This listing is not open for offers.' }
        const { nowIso } = now()
        const made = buildOffer({ lead, listing, values, data, templates: TEMPLATES, nowIso })
        dispatch(offerCreated(made))
        note(lead, `Offer created from this lead: $${Number(values.offerAmount).toLocaleString('en-US')}`)
        audit('OFFER_CREATED', 'OFFER', made.offer.id, lead, nowIso)
        notify.success('Offer created', `An offer was made for ${lead.contactName}.`)
        return { ok: true, id: made.offer.id }
      },

      /** Accepts an offer of the lead. */
      acceptOffer(lead: LeadRecord, offerId: string, status: string): CreateResult {
        if (!people.can(ANSWER_OFFER_PERMISSION)) return { ok: false, error: 'You may not answer offers.' }
        if (!canAcceptOffer(status)) return { ok: false, error: 'This offer has been answered already.' }
        const { nowIso } = now()
        dispatch(offerAccepted({ offerId, at: nowIso }))
        note(lead, 'An offer was marked accepted')
        audit('OFFER_ACCEPTED', 'OFFER', offerId, lead, nowIso)
        notify.success('Offer accepted', 'A deal can be made from it now.')
        return { ok: true, id: offerId }
      },

      createTransaction(lead: LeadRecord, values: TransactionValues): CreateResult {
        if (!people.can(CREATE_PERMISSION.transaction)) return { ok: false, error: 'You may not make deals.' }
        const rule = transactionEligibility(lead, data)
        if (!rule.ok) return refuse(rule)
        const offer = rule.offers.find((o) => o.id === values.offerId)
        if (!offer) return { ok: false, error: 'Choose an accepted offer that has no deal yet.' }
        const { nowIso } = now()
        const side = lead.leadType === 'SELLER' ? 'SELLER' : 'BUYER'
        const tx = buildTransaction({
          lead,
          offer,
          values,
          data,
          stageId: underContractStage(side, pipelines, people.tenantId),
          templates: TEMPLATES,
          today: nowIso.slice(0, 10),
          nowIso,
        })
        dispatch(transactionCreated(tx))
        note(lead, `Deal created from this lead's accepted offer, closing ${values.scheduledClosingDate}`)
        audit('TRANSACTION_CREATED', 'TRANSACTION', tx.id, lead, nowIso)
        notify.success('Deal created', `A deal was made for ${lead.contactName}.`)
        return { ok: true, id: tx.id }
      },
    }
  }, [dispatch, people, data, pipelines])
}

export type CreateRecords = ReturnType<typeof useCreateRecords>
