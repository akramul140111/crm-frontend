'use client'

import {
  BadgeDollarSignIcon,
  CalendarClockIcon,
  CalendarCheckIcon,
  FileSignatureIcon,
  HandCoinsIcon,
  HouseIcon,
  KeyRoundIcon,
  LandmarkIcon,
  PiggyBankIcon,
  UserRoundIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { StatusBadge } from '@/components/admin/status-badge'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  MOCK_NOW,
  formatDate,
  formatDateTime,
  humanize,
} from '@/features/super-admin/platform-control/shared/format'
import { leadHref } from '@/features/team-admin/leads-crm/lead-detail/lead-href'
import { FieldGrid, MiniTable, SectionCard } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { phaseLabel } from '@/features/team-admin/leads-crm/listings/listings-data'
import {
  daysBetween,
  propertyLine,
  type OfferDetail,
} from '@/features/team-admin/leads-crm/listings/record-detail-data'
import {
  BackButton,
  OFFER_TONE,
  PhaseLine,
  RecordCrumbs,
  RecordHero,
  recordHref,
  useTabParam,
} from '@/features/team-admin/leads-crm/listings/record-ui'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { fullName } from '@/features/team-admin/people/people-data'
import { usd } from '@/features/team-admin/people/users/format'
import { cn } from '@/lib/utils'

const TABS = ['overview', 'negotiation', 'related'] as const
const TAB_LABEL: Record<(typeof TABS)[number], string> = {
  overview: 'Overview',
  negotiation: 'Negotiation',
  related: 'Related',
}

/** "in 5 days", "5 days ago" or "today" for a date, from now. */
const when = (iso: string | null) => {
  const d = daysBetween(iso, MOCK_NOW)
  if (d === null) return null
  if (d === 0) return 'today'
  const n = Math.abs(d)
  return `${d > 0 ? 'in ' : ''}${n} ${n === 1 ? 'day' : 'days'}${d < 0 ? ' ago' : ''}`
}

/**
 * One offer's own page: the amount and the terms at the top, then tabs for the terms and the people on the offer, the
 * negotiation (the offer as first made and every counter, with what each changed) and the records it is tied to. Read
 * only: the agents work the offer.
 */
export function OfferDetailView({ scope, detail }: { scope: TenantLeads; detail: OfferDetail }) {
  const { people } = scope
  const { offer, buyer, seller, listing, transaction } = detail
  const initial = useTabParam(TABS)
  const [tab, setTab] = useState<string>(initial)
  const agent = (id: string | null | undefined) => {
    const user = people.users.find((u) => u.id === id)
    return user ? fullName(user) : 'Not assigned'
  }
  const address = detail.property
    ? `${detail.property.address.street}, ${detail.property.address.city}`
    : propertyLine(offer.propertyId)
  const counterpart = buyer?.name ?? offer.externalCounterpartyAgent ?? 'Outside buyer'
  const down =
    offer.downPaymentPercent == null ? null : Math.round(offer.currentAmount * offer.downPaymentPercent) / 100
  const expires = when(offer.expiresAt)

  return (
    <div className="flex w-full flex-col gap-6" data-crm={people.crm}>
      <RecordCrumbs crm={people.crm} current={`Offer on ${address}`} />

      <RecordHero
        icon={FileSignatureIcon}
        title={`Offer on ${address}`}
        label="About the offer"
        subtitle={
          <>
            {counterpart}
            {offer.submittedAt ? ` · Submitted ${formatDate(offer.submittedAt)}` : ' · Not submitted yet'}
          </>
        }
        badges={
          <>
            <StatusBadge tone={OFFER_TONE[offer.status] ?? 'neutral'}>{humanize(offer.status)}</StatusBadge>
            <Badge variant="outline">{humanize(offer.financingType)}</Badge>
            <Badge variant="outline">Version {offer.currentVersion}</Badge>
            <Badge variant="secondary">{phaseLabel(detail.phaseId) ?? 'Out of the line'}</Badge>
          </>
        }
        actions={
          <>
            <BackButton crm={people.crm} tab="offers">
              Back to offers
            </BackButton>
            {listing && (
              <Link
                href={recordHref(people.crm, 'listings', listing.id)}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <HouseIcon data-icon="inline-start" aria-hidden />
                Open the listing
              </Link>
            )}
            {(buyer?.leadId ?? seller?.leadId) && (
              <Link
                href={leadHref(people.crm, (buyer?.leadId ?? seller?.leadId) as string)}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <UserRoundIcon data-icon="inline-start" aria-hidden />
                Open the lead
              </Link>
            )}
            {transaction && (
              <Link
                href={recordHref(people.crm, 'transactions', transaction.id)}
                className={buttonVariants({ size: 'sm' })}
              >
                <KeyRoundIcon data-icon="inline-start" aria-hidden />
                Open the deal
              </Link>
            )}
          </>
        }
        figures={[
          {
            icon: BadgeDollarSignIcon,
            label: 'Offer',
            value: usd(offer.currentAmount),
            note:
              detail.moved === 0
                ? 'As first made'
                : `${detail.moved > 0 ? '+' : '-'}${usd(Math.abs(detail.moved))} from ${usd(offer.offerAmount)}`,
          },
          { icon: HandCoinsIcon, label: 'Earnest money', value: usd(offer.earnestMoney) },
          {
            icon: PiggyBankIcon,
            label: 'Down payment',
            value: offer.downPaymentPercent == null ? '—' : `${offer.downPaymentPercent}%`,
            note: down == null ? undefined : usd(down),
          },
          { icon: LandmarkIcon, label: 'Financing', value: humanize(offer.financingType) },
          {
            icon: CalendarClockIcon,
            label: offer.respondedAt ? 'Answered' : 'Expires',
            value: offer.respondedAt
              ? formatDate(offer.respondedAt)
              : offer.expiresAt
                ? formatDate(offer.expiresAt)
                : '—',
            note: offer.respondedAt ? undefined : expires,
          },
          {
            icon: CalendarCheckIcon,
            label: 'Proposed closing',
            value: offer.proposedClosingDate ? formatDate(offer.proposedClosingDate) : '—',
            note: when(offer.proposedClosingDate),
          },
        ]}
      />

      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <TabsList aria-label="Offer sections" className="max-w-full">
          {TABS.map((t) => (
            <TabsTrigger key={t} value={t}>
              {TAB_LABEL[t]}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="flex flex-col gap-6">
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <SectionCard
              id="offer-terms"
              title="Offer terms"
              description="The money, the conditions and the dates."
            >
              <FieldGrid
                items={[
                  { label: 'Current offer', value: usd(offer.currentAmount) },
                  { label: 'First offer', value: usd(offer.offerAmount) },
                  {
                    label: 'Accepted at',
                    value: offer.acceptedAmount == null ? 'Not accepted' : usd(offer.acceptedAmount),
                  },
                  { label: 'Earnest money', value: usd(offer.earnestMoney) },
                  { label: 'Financing', value: humanize(offer.financingType) },
                  {
                    label: 'Down payment',
                    value: offer.downPaymentPercent == null ? null : `${offer.downPaymentPercent}%`,
                  },
                  {
                    label: 'Inspection period',
                    value: offer.inspectionPeriodDays == null ? null : `${offer.inspectionPeriodDays} days`,
                  },
                  {
                    label: 'Proposed closing',
                    value: offer.proposedClosingDate ? formatDate(offer.proposedClosingDate) : null,
                  },
                  {
                    label: 'Submitted',
                    value: offer.submittedAt ? formatDateTime(offer.submittedAt) : 'Not yet',
                  },
                  { label: 'Expires', value: offer.expiresAt ? formatDateTime(offer.expiresAt) : null },
                  {
                    label: 'Answered',
                    value: offer.respondedAt ? formatDateTime(offer.respondedAt) : 'Not yet',
                  },
                  { label: 'Version', value: offer.currentVersion },
                  {
                    label: 'Buyer portal review',
                    value: offer.buyerPortalReviewStatus
                      ? humanize(offer.buyerPortalReviewStatus)
                      : 'Not asked',
                  },
                  { label: 'Linked loan', value: offer.mortgageLoanId },
                ]}
              />
              <div className="flex flex-col gap-2">
                <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                  Contingencies
                </h3>
                {offer.contingencies.length === 0 ? (
                  <p className="text-sm">None: the offer has no conditions.</p>
                ) : (
                  <ul className="flex flex-wrap gap-2" aria-label="Contingencies">
                    {offer.contingencies.map((c) => (
                      <li key={c}>
                        <Badge variant="secondary">{humanize(c)}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </SectionCard>
            <div className="flex min-w-0 flex-col gap-6">
              <SectionCard id="offer-people" title="People on the offer">
                <FieldGrid
                  className="sm:grid-cols-1 lg:grid-cols-1 xl:grid-cols-1"
                  items={[
                    { label: 'Buyer', value: buyer?.name ?? 'Not one of ours' },
                    { label: 'Seller', value: seller?.name ?? 'Not one of ours' },
                    { label: 'Buyer’s agent', value: agent(offer.buyerAgentUserId) },
                    { label: 'Listing agent', value: agent(offer.listingAgentUserId) },
                    { label: 'Prepared by', value: agent(offer.preparedByUserId) },
                    { label: 'Other side', value: offer.externalCounterpartyAgent },
                  ]}
                />
              </SectionCard>
              <SectionCard id="offer-phase" title="Workflow phase">
                <PhaseLine phaseId={detail.phaseId} />
              </SectionCard>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="negotiation" className="flex flex-col gap-6">
          <SectionCard
            id="offer-negotiation"
            title="Negotiation"
            description="The offer as first made, then each counter, oldest first."
          >
            <ol className="flex flex-col gap-4" aria-label="Negotiation steps">
              {detail.steps.map((s, i) => {
                const before = i === 0 ? null : detail.steps[i - 1].amount
                const change = before === null ? null : s.amount - before
                return (
                  <li key={s.key} className="relative flex gap-4" data-direction={s.from}>
                    <span
                      aria-hidden
                      className={cn(
                        'grid size-9 shrink-0 place-items-center rounded-full border text-sm font-semibold tabular-nums',
                        s.from === 'BUYER' ? 'bg-primary/10 text-primary' : 'bg-warning/10 text-warning',
                      )}
                    >
                      {s.version}
                    </span>
                    <div className="bg-card flex min-w-0 flex-1 flex-col gap-2 rounded-xl border p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold">
                          {s.from === 'BUYER' ? 'The buyer' : 'The seller'}{' '}
                          {i === 0 ? 'offered' : 'countered with'}{' '}
                          <span className="tabular-nums">{usd(s.amount)}</span>
                          {change !== null && change !== 0 && (
                            <span className="text-muted-foreground ml-2 text-xs font-normal tabular-nums">
                              {change > 0 ? '+' : '-'}
                              {usd(Math.abs(change))}
                            </span>
                          )}
                        </p>
                        <StatusBadge tone={OFFER_TONE[s.status] ?? 'neutral'}>
                          {humanize(s.status)}
                        </StatusBadge>
                      </div>
                      {s.changedTerms.length > 0 && (
                        <ul
                          className="flex flex-wrap gap-2"
                          aria-label={`Terms changed in version ${s.version}`}
                        >
                          {s.changedTerms.map((t) => (
                            <li key={t.label}>
                              <Badge variant="outline">
                                {t.label}: {t.value}
                              </Badge>
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className="text-muted-foreground text-xs">
                        {formatDateTime(s.at)}
                        {s.respondedAt ? ` · Answered ${formatDateTime(s.respondedAt)}` : ''}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ol>
          </SectionCard>
        </TabsContent>

        <TabsContent value="related" className="flex flex-col gap-6">
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <SectionCard id="offer-listing" title="Listing and property">
              {listing ? (
                <div className="flex flex-col gap-3">
                  <FieldGrid
                    className="sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2"
                    items={[
                      { label: 'Property', value: address },
                      { label: 'List price', value: usd(listing.listPrice) },
                      { label: 'Listing status', value: humanize(listing.status) },
                      { label: 'Days on market', value: listing.daysOnMarket },
                    ]}
                  />
                  <Link
                    href={recordHref(people.crm, 'listings', listing.id)}
                    className="text-primary text-sm font-medium underline-offset-4 hover:underline"
                  >
                    Open the listing
                  </Link>
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">This offer is not tied to a listing.</p>
              )}
            </SectionCard>
            <SectionCard id="offer-deal" title="The deal">
              {transaction ? (
                <div className="flex flex-col gap-3">
                  <FieldGrid
                    className="sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-2"
                    items={[
                      { label: 'Status', value: humanize(transaction.status) },
                      { label: 'Sale price', value: usd(transaction.salePrice) },
                      { label: 'Contract date', value: formatDate(transaction.contractDate) },
                      {
                        label: 'Closing',
                        value: formatDate(transaction.actualClosingDate ?? transaction.scheduledClosingDate),
                      },
                    ]}
                  />
                  <Link
                    href={recordHref(people.crm, 'transactions', transaction.id)}
                    className="text-primary text-sm font-medium underline-offset-4 hover:underline"
                  >
                    Open the deal
                  </Link>
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">This offer has not become a deal.</p>
              )}
            </SectionCard>
          </div>
          <SectionCard
            id="offer-estimates"
            title="Payment estimates"
            description="What the buyer was shown for this property, with an illustrative rate."
          >
            <MiniTable
              caption="Payment estimates"
              rows={detail.estimates}
              getKey={(e) => e.id}
              empty="The buyer has not run an estimate for this property."
              columns={[
                { header: 'Run', cell: (e) => formatDateTime(e.computedAt) },
                {
                  header: 'Price',
                  cell: (e) => usd((e.inputs as { price: number }).price),
                  className: 'tabular-nums',
                },
                {
                  header: 'Down',
                  cell: (e) => `${(e.inputs as { downPaymentPercent: number }).downPaymentPercent}%`,
                  className: 'tabular-nums',
                },
                {
                  header: 'Loan',
                  cell: (e) => usd((e.outputs as { loanAmount: number }).loanAmount),
                  className: 'tabular-nums',
                },
                {
                  header: 'Monthly payment',
                  cell: (e) =>
                    usd(Math.round((e.outputs as { totalMonthlyPayment: number }).totalMonthlyPayment)),
                  className: 'tabular-nums',
                },
                { header: 'Asked through', cell: (e) => humanize(e.requestedVia) },
              ]}
            />
          </SectionCard>
        </TabsContent>
      </Tabs>
    </div>
  )
}
