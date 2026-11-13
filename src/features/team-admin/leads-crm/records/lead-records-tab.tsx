'use client'

import Link from 'next/link'
import { StatusBadge } from '@/components/admin/status-badge'
import { buttonVariants } from '@/components/ui/button'
import { formatDate, humanize } from '@/features/super-admin/platform-control/shared/format'
import { MiniTable, SectionCard } from '@/features/team-admin/leads-crm/lead-detail/lead-detail-ui'
import { loanFileHref } from '@/features/team-admin/leads-crm/loan-files/loan-file-href'
import { loanStatusTone, statusLabel } from '@/features/team-admin/leads-crm/loan-files/loan-files-data'
import { listingStatusLabel, type OfferRow } from '@/features/team-admin/leads-crm/listings/listings-data'
import {
  DEAL_TONE,
  LISTING_TONE,
  OFFER_TONE,
  recordHref,
} from '@/features/team-admin/leads-crm/listings/record-ui'
import { NO_RECORDS, type OfferRole } from '@/features/team-admin/leads-crm/records/lead-records'
import { useLeadRecordsIndex } from '@/features/team-admin/leads-crm/records/use-records'
import type { LeadRecord } from '@/features/team-admin/leads-crm/types'
import type { TenantLeads } from '@/features/team-admin/leads-crm/use-tenant-leads'
import { crmPath } from '@/features/team-admin/navigation/paths'
import { usd } from '@/features/team-admin/people/users/format'

const OPEN = (label: string) => `Open ${label}`

/** A link to a record's own page, drawn as a small button. */
function OpenLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} aria-label={label} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
      Open
    </Link>
  )
}

/** The link to the page that lists every record of a kind, shown at the head of its section. */
function ViewAll({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
      {children}
    </Link>
  )
}

/**
 * The "Related records" tab of a lead's page: every record that was made for this lead, with a link to each. The Mortgage CRM
 * has the loan file; the Realtor CRM has the listing (for a seller), the offers and the deal. A kind the lead has none of says
 * so instead of leaving a gap. The same records are listed, with the lead named, on the Loan Files and Listings & Transactions pages.
 */
export function LeadRecordsTab({
  lead,
  scope,
  nameOf,
  actions,
  offerAction,
}: {
  lead: LeadRecord
  scope: TenantLeads
  nameOf: (id: string | null | undefined) => string
  /** The buttons that make a record of each kind, for a person who may; each is shown at the head of its section. */
  actions?: Partial<Record<'loan' | 'listing' | 'offer' | 'transaction', React.ReactNode>>
  /** What can be done to one offer, such as accepting it, for a person who may. The column is left out when it is not given. */
  offerAction?: (item: { offer: OfferRow; role: OfferRole }) => React.ReactNode
}) {
  const crm = scope.people.crm
  const records = useLeadRecordsIndex(scope).get(lead.id) ?? NO_RECORDS

  if (crm === 'mortgage') {
    return (
      <SectionCard
        id="related-loan"
        title="Loan file"
        description="A lead has at most one loan file. It is listed with the others in Loan Files."
        action={
          <span className="flex flex-wrap items-center gap-1">
            {actions?.loan}
            <ViewAll href={crmPath(crm, '/team-admin/loan-files')}>All loan files</ViewAll>
          </span>
        }
      >
        <MiniTable
          caption="Loan files of this lead"
          rows={records.loans}
          getKey={(l) => l.id}
          empty="No loan file has been created for this lead yet."
          columns={[
            {
              header: 'Loan file',
              cell: (l) => (
                <Link
                  href={loanFileHref(crm, l.id)}
                  className="text-primary font-medium whitespace-nowrap underline-offset-4 hover:underline"
                >
                  {l.loanNumber}
                </Link>
              ),
            },
            {
              header: 'Status',
              cell: (l) => <StatusBadge tone={loanStatusTone(l.status)}>{statusLabel(l.status)}</StatusBadge>,
            },
            { header: 'Purpose', cell: (l) => `${humanize(l.purpose)} · ${humanize(l.loanType)}` },
            { header: 'Loan amount', cell: (l) => usd(l.amount), className: 'tabular-nums' },
            { header: 'Loan officer', cell: (l) => nameOf(l.loanOfficerId) },
            {
              header: 'Expected closing',
              cell: (l) => (l.expectedClosing ? formatDate(l.expectedClosing) : 'Not set'),
            },
            {
              header: 'Open',
              cell: (l) => <OpenLink href={loanFileHref(crm, l.id)} label={OPEN(l.loanNumber)} />,
            },
          ]}
        />
      </SectionCard>
    )
  }

  const isSeller = lead.leadType === 'SELLER'
  const isBuyer = lead.leadType === 'BUYER'
  const hasAny = records.total > 0
  const listingsPage = crmPath(crm, '/team-admin/listings-transactions')

  return (
    <div className="flex flex-col gap-6">
      {!isSeller && !isBuyer && !hasAny && (
        <SectionCard id="related-none" title="Related records">
          <p className="text-muted-foreground text-sm">
            This is a {humanize(lead.leadType).toLowerCase()} lead, so no listing, offer or deal is linked to
            it.
          </p>
        </SectionCard>
      )}

      {(isSeller || records.listings.length > 0) && (
        <SectionCard
          id="related-listing"
          title="Listing"
          description="The listing of this seller. A seller has one listing, shown with the others in Listings & Transactions."
          action={
            <span className="flex flex-wrap items-center gap-1">
              {actions?.listing}
              <ViewAll href={listingsPage}>All listings</ViewAll>
            </span>
          }
        >
          <MiniTable
            caption="Listings of this lead"
            rows={records.listings}
            getKey={(l) => l.id}
            empty="No listing has been created for this seller yet."
            columns={[
              {
                header: 'Property',
                cell: (l) => (
                  <Link
                    href={recordHref(crm, 'listings', l.id)}
                    className="text-primary font-medium underline-offset-4 hover:underline"
                  >
                    {l.address}
                  </Link>
                ),
              },
              {
                header: 'Status',
                cell: (l) => (
                  <StatusBadge tone={LISTING_TONE[l.status] ?? 'neutral'}>
                    {listingStatusLabel(l.status)}
                  </StatusBadge>
                ),
              },
              { header: 'List price', cell: (l) => usd(l.price), className: 'tabular-nums' },
              { header: 'Listing agent', cell: (l) => nameOf(l.agentUserId) },
              { header: 'Offers', cell: (l) => l.offers, className: 'tabular-nums' },
              {
                header: 'Open',
                cell: (l) => <OpenLink href={recordHref(crm, 'listings', l.id)} label={OPEN(l.address)} />,
              },
            ]}
          />
        </SectionCard>
      )}

      {(isSeller || isBuyer || records.offers.length > 0) && (
        <SectionCard
          id="related-offers"
          title="Offers"
          description={
            isSeller
              ? 'Offers made on this seller’s listing.'
              : 'Offers this buyer made. A buyer can make many offers.'
          }
          action={
            <span className="flex flex-wrap items-center gap-1">
              {actions?.offer}
              <ViewAll href={`${listingsPage}?tab=offers`}>All offers</ViewAll>
            </span>
          }
        >
          <MiniTable
            caption="Offers of this lead"
            rows={records.offers}
            getKey={(o) => o.offer.id}
            empty={isSeller ? 'No offer has been made on this listing yet.' : 'No offer has been made yet.'}
            columns={[
              {
                header: 'Property',
                cell: (o) => (
                  <Link
                    href={recordHref(crm, 'offers', o.offer.id)}
                    className="text-primary font-medium underline-offset-4 hover:underline"
                  >
                    {o.offer.address}
                  </Link>
                ),
              },
              { header: 'This lead is the', cell: (o) => humanize(o.role) },
              { header: 'From', cell: (o) => o.offer.buyer },
              { header: 'Offer', cell: (o) => usd(o.offer.amount), className: 'tabular-nums' },
              {
                header: 'Status',
                cell: (o) => (
                  <StatusBadge tone={OFFER_TONE[o.offer.status] ?? 'neutral'}>
                    {humanize(o.offer.status)}
                  </StatusBadge>
                ),
              },
              {
                header: 'Open',
                cell: (o) => (
                  <OpenLink
                    href={recordHref(crm, 'offers', o.offer.id)}
                    label={OPEN(`offer on ${o.offer.address}`)}
                  />
                ),
              },
              ...(offerAction
                ? [{ header: 'Action', cell: (o: (typeof records.offers)[number]) => offerAction(o) }]
                : []),
            ]}
          />
        </SectionCard>
      )}

      {(isSeller || isBuyer || records.transactions.length > 0) && (
        <SectionCard
          id="related-deal"
          title="Deal"
          description="A lead has at most one deal (transaction). It is made once an offer is accepted."
          action={
            <span className="flex flex-wrap items-center gap-1">
              {actions?.transaction}
              <ViewAll href={`${listingsPage}?tab=transactions`}>All deals</ViewAll>
            </span>
          }
        >
          <MiniTable
            caption="Deals of this lead"
            rows={records.transactions}
            getKey={(t) => t.id}
            empty="No deal has been created for this lead yet."
            columns={[
              {
                header: 'Property',
                cell: (t) => (
                  <Link
                    href={recordHref(crm, 'transactions', t.id)}
                    className="text-primary font-medium underline-offset-4 hover:underline"
                  >
                    {t.address}
                  </Link>
                ),
              },
              { header: 'Side', cell: (t) => `${humanize(t.side)} side` },
              {
                header: 'Status',
                cell: (t) => (
                  <StatusBadge tone={DEAL_TONE[t.status] ?? 'neutral'}>{humanize(t.status)}</StatusBadge>
                ),
              },
              { header: 'Sale price', cell: (t) => usd(t.price), className: 'tabular-nums' },
              { header: 'Closing', cell: (t) => (t.closingDate ? formatDate(t.closingDate) : 'Not set') },
              {
                header: 'Open',
                cell: (t) => (
                  <OpenLink
                    href={recordHref(crm, 'transactions', t.id)}
                    label={OPEN(`deal on ${t.address}`)}
                  />
                ),
              },
            ]}
          />
        </SectionCard>
      )}
    </div>
  )
}
