'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { SelectField, TextField } from '@/components/admin/form-fields'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { humanize } from '@/features/super-admin/platform-control/shared/format'
import { propertyLine } from '@/features/team-admin/leads-crm/listings/record-detail-data'
import {
  FINANCING_TYPES,
  LISTING_STATUSES,
  LOAN_PURPOSES,
  LOAN_PURPOSE_LABEL,
  LOAN_TYPES,
  LOAN_TYPE_LABEL,
  OFFER_STARTS,
  PROPERTY_TYPES,
  listingSchema,
  loanSchema,
  offerSchema,
  transactionSchema,
  type ListingInput,
  type ListingValues,
  type LoanInput,
  type LoanValues,
  type OfferInput,
  type OfferValues,
  type TransactionInput,
  type TransactionValues,
} from '@/features/team-admin/leads-crm/records/create-records'
import type { CreateRecords, CreateResult } from '@/features/team-admin/leads-crm/records/use-create-records'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import { usd } from '@/features/team-admin/people/users/format'

interface DialogProps {
  lead: LeadRecord
  scope: TenantLeads
  creator: CreateRecords
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** The people an organization can give a record to: its active users. */
function useUserOptions(scope: TenantLeads) {
  return useMemo(
    () =>
      scope.people.users
        .filter((u) => u.status === 'ACTIVE')
        .map((u) => ({ value: u.id, label: fullName(u) })),
    [scope.people.users],
  )
}

const labelled = (values: readonly string[]) => values.map((v) => ({ value: v, label: humanize(v) }))

/** The person a new record goes to by default: the one making it, else the owner of the lead. */
const defaultPerson = (scope: TenantLeads, lead: LeadRecord) => {
  const options = scope.people.users.filter((u) => u.status === 'ACTIVE')
  return (
    options.find((u) => u.id === scope.people.actorId)?.id ??
    options.find((u) => u.id === lead.primaryAgentUserId)?.id ??
    ''
  )
}

/** The frame every creation form shares: the title, what it will do, the error if it was refused, and the two buttons. */
function Frame({
  title,
  what,
  lead,
  open,
  onOpenChange,
  submitLabel,
  formLabel,
  onSubmit,
  error,
  children,
}: {
  title: string
  what: string
  lead: LeadRecord
  open: boolean
  onOpenChange: (open: boolean) => void
  submitLabel: string
  formLabel: string
  onSubmit: React.FormEventHandler<HTMLFormElement>
  error: string | null
  children: React.ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            For {lead.contactName}. {what} Sample data: it stays in this browser tab and nothing is sent.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="grid gap-4" aria-label={formLabel}>
          <FieldGroup>{children}</FieldGroup>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Runs a creation, closes on success, and keeps the reason on screen when it was refused. */
function useSubmit<V>(make: (values: V) => CreateResult, onOpenChange: (open: boolean) => void) {
  const [error, setError] = useState<string | null>(null)
  return {
    error,
    submit: (values: V) => {
      const result = make(values)
      if (result.ok) {
        setError(null)
        onOpenChange(false)
      } else setError(result.error)
    },
  }
}

// --- Loan file --------------------------------------------------------------------------------------------------------

/** Makes the loan file of a Mortgage lead. It is tied to the lead and listed in Loan Files. */
export function CreateLoanDialog(props: DialogProps) {
  return props.open ? <LoanForm key={props.lead.id} {...props} /> : null
}

function LoanForm({ lead, scope, creator, open, onOpenChange }: DialogProps) {
  const officers = useUserOptions(scope)
  const form = useForm<LoanInput, unknown, LoanValues>({
    resolver: zodResolver(loanSchema),
    defaultValues: {
      loanPurpose: 'PURCHASE',
      loanType: 'CONVENTIONAL',
      loanAmount: '',
      loanOfficerId: defaultPerson(scope, lead),
    },
  })
  const { error, submit } = useSubmit((v: LoanValues) => creator.createLoan(lead, v), onOpenChange)
  return (
    <Frame
      title="Create loan file"
      what="The loan file is linked to this lead and appears in Loan Files, at pre-qualification."
      lead={lead}
      open={open}
      onOpenChange={onOpenChange}
      submitLabel="Create loan file"
      formLabel="New loan file"
      onSubmit={form.handleSubmit(submit)}
      error={error}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          control={form.control}
          name="loanPurpose"
          label="Purpose"
          options={LOAN_PURPOSES.map((v) => ({ value: v, label: LOAN_PURPOSE_LABEL[v] }))}
        />
        <SelectField
          control={form.control}
          name="loanType"
          label="Loan type"
          options={LOAN_TYPES.map((v) => ({ value: v, label: LOAN_TYPE_LABEL[v] }))}
        />
      </div>
      <TextField
        control={form.control}
        name="loanAmount"
        label="Loan amount"
        inputMode="numeric"
        placeholder="350000"
        description="In whole dollars."
      />
      <SelectField control={form.control} name="loanOfficerId" label="Loan officer" options={officers} />
    </Frame>
  )
}

// --- Listing ---------------------------------------------------------------------------------------------------------------

/** Makes the listing of a seller lead, with its property. A seller has one listing. */
export function CreateListingDialog(props: DialogProps) {
  return props.open ? <ListingForm key={props.lead.id} {...props} /> : null
}

function ListingForm({ lead, scope, creator, open, onOpenChange }: DialogProps) {
  const agents = useUserOptions(scope)
  const form = useForm<ListingInput, unknown, ListingValues>({
    resolver: zodResolver(listingSchema),
    defaultValues: {
      street: '',
      city: '',
      state: '',
      zip: '',
      propertyType: 'SINGLE_FAMILY',
      listPrice: '',
      status: 'COMING_SOON',
      listingAgentUserId: defaultPerson(scope, lead),
    },
  })
  const { error, submit } = useSubmit((v: ListingValues) => creator.createListing(lead, v), onOpenChange)
  return (
    <Frame
      title="Create listing"
      what="The listing is linked to this seller and appears in Listings & Transactions."
      lead={lead}
      open={open}
      onOpenChange={onOpenChange}
      submitLabel="Create listing"
      formLabel="New listing"
      onSubmit={form.handleSubmit(submit)}
      error={error}
    >
      <TextField control={form.control} name="street" label="Street" autoComplete="off" />
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField control={form.control} name="city" label="City" autoComplete="off" />
        <TextField control={form.control} name="state" label="State" placeholder="CO" autoComplete="off" />
        <TextField
          control={form.control}
          name="zip"
          label="ZIP code"
          inputMode="numeric"
          autoComplete="off"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          control={form.control}
          name="propertyType"
          label="Property type"
          options={labelled(PROPERTY_TYPES)}
        />
        <TextField
          control={form.control}
          name="listPrice"
          label="List price"
          inputMode="numeric"
          description="In whole dollars."
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          control={form.control}
          name="status"
          label="Status"
          options={labelled(LISTING_STATUSES)}
        />
        <SelectField
          control={form.control}
          name="listingAgentUserId"
          label="Listing agent"
          options={agents}
        />
      </div>
    </Frame>
  )
}

// --- Offer ---------------------------------------------------------------------------------------------------------------

/** Makes an offer by a buyer lead on a listing that is open for offers. A buyer can make many. */
export function CreateOfferDialog(props: DialogProps) {
  return props.open ? <OfferForm key={props.lead.id} {...props} /> : null
}

function OfferForm({ lead, scope, creator, open, onOpenChange }: DialogProps) {
  const agents = useUserOptions(scope)
  const rule = creator.offer(lead)
  const listings = useMemo(
    () =>
      rule.ok
        ? rule.listings.map((l) => ({
            value: l.id,
            label: `${propertyLine(l.propertyId, creator.data.properties)} · ${usd(l.listPrice)}`,
          }))
        : [],
    [rule, creator.data.properties],
  )
  const form = useForm<OfferInput, unknown, OfferValues>({
    resolver: zodResolver(offerSchema),
    defaultValues: {
      listingId: '',
      offerAmount: '',
      financingType: 'CONVENTIONAL',
      earnestMoney: '',
      expiresOn: '',
      status: 'DRAFT',
      buyerAgentUserId: defaultPerson(scope, lead),
    },
  })
  const { error, submit } = useSubmit((v: OfferValues) => creator.createOffer(lead, v), onOpenChange)
  return (
    <Frame
      title="Create offer"
      what="The offer is linked to this buyer and appears in Listings & Transactions."
      lead={lead}
      open={open}
      onOpenChange={onOpenChange}
      submitLabel="Create offer"
      formLabel="New offer"
      onSubmit={form.handleSubmit(submit)}
      error={error}
    >
      <SelectField control={form.control} name="listingId" label="Listing" options={listings} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          control={form.control}
          name="offerAmount"
          label="Offer amount"
          inputMode="numeric"
          description="In whole dollars."
        />
        <SelectField
          control={form.control}
          name="financingType"
          label="Financing"
          options={labelled(FINANCING_TYPES)}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          control={form.control}
          name="earnestMoney"
          label="Earnest money (optional)"
          inputMode="numeric"
        />
        <TextField control={form.control} name="expiresOn" label="Expires on (optional)" type="date" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          control={form.control}
          name="status"
          label="Start as"
          options={OFFER_STARTS.map((s) => ({ value: s, label: s === 'DRAFT' ? 'A draft' : 'Submitted' }))}
        />
        <SelectField control={form.control} name="buyerAgentUserId" label="Buyer’s agent" options={agents} />
      </div>
    </Frame>
  )
}

// --- Deal ----------------------------------------------------------------------------------------------------------------

/** Makes the deal of a lead from an offer that was accepted. A lead has at most one. */
export function CreateTransactionDialog(props: DialogProps) {
  return props.open ? <TransactionForm key={props.lead.id} {...props} /> : null
}

function TransactionForm({ lead, scope, creator, open, onOpenChange }: DialogProps) {
  const agents = useUserOptions(scope)
  const rule = creator.transaction(lead)
  const offers = useMemo(
    () =>
      rule.ok
        ? rule.offers.map((o) => ({
            value: o.id,
            label: `${propertyLine(o.propertyId, creator.data.properties)} · ${usd(o.acceptedAmount ?? o.currentAmount)}`,
          }))
        : [],
    [rule, creator.data.properties],
  )
  const form = useForm<TransactionInput, unknown, TransactionValues>({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      offerId: rule.ok && rule.offers.length === 1 ? rule.offers[0].id : '',
      scheduledClosingDate: '',
      commissionRatePercent: '',
      agentUserId: defaultPerson(scope, lead),
    },
  })
  const { error, submit } = useSubmit(
    (v: TransactionValues) => creator.createTransaction(lead, v),
    onOpenChange,
  )
  return (
    <Frame
      title="Create deal"
      what="The deal starts under contract, at the price of the accepted offer, and appears in Listings & Transactions."
      lead={lead}
      open={open}
      onOpenChange={onOpenChange}
      submitLabel="Create deal"
      formLabel="New deal"
      onSubmit={form.handleSubmit(submit)}
      error={error}
    >
      <SelectField control={form.control} name="offerId" label="Accepted offer" options={offers} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField control={form.control} name="scheduledClosingDate" label="Closing date" type="date" />
        <TextField
          control={form.control}
          name="commissionRatePercent"
          label="Commission rate % (optional)"
          inputMode="decimal"
          description="Such as 2.5. The agent and brokerage split is not set here."
        />
      </div>
      <SelectField control={form.control} name="agentUserId" label="Agent" options={agents} />
    </Frame>
  )
}
